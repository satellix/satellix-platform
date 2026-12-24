/*
 * Enotna predstavitev napake in odgovora za cel vmesnik.
 *
 * Zaledje lahko odgovori na tri razlicne nacine, ki jih tukaj poenotimo v ApiError:
 *   1. "problem" - telo je RFC 9457 Problem Details (application/problem+json),
 *   2. "http"    - statusna koda z napako, a brez uporabnega telesa (npr. 401 iz Quarkus OIDC
 *                  ali 501, ki ga pogodba sploh ne navaja),
 *   3. "network" - odgovora sploh ni (streznik ni dosegljiv, prekinjena povezava).
 * Posebej oznacimo se "proxy": odgovor je sestavil Vite dev proxy, ker zaledje ne tece.
 */
import type { components } from "./generated/satellite";

export type Problem = components["schemas"]["Problem"];
export type FieldError = components["schemas"]["FieldError"];

export type ApiName = "satellite" | "notification";

/** Od kod je odgovor dejansko prisel. Dolocimo iz glav odgovora, ne iz nastavitev. */
export type ResponseSource = "live" | "mock" | "proxy";

export type ApiErrorKind = "problem" | "http" | "network" | "proxy";

/** Podatki o odgovoru, ki jih prikazujemo ob vsaki sekciji (koda, trajanje, vir). */
export interface ResponseMeta {
  api: ApiName;
  method: string;
  /** Pot in poizvedba, kot sta bili poslani (npr. /api/satellite/satellites?limit=20). */
  url: string;
  /** null pomeni, da odgovora ni bilo. */
  status: number | null;
  statusText: string;
  durationMs: number;
  source: ResponseSource;
  /** Cas prejema odgovora (Date.now()). */
  receivedAt: number;
  /** Izbrane glave, pomembne za prikaz (Retry-After, Location, Cache-Control ...). */
  headers: Record<string, string>;
  /** Surovo telo odgovora kot besedilo; null, ce telesa ni. */
  bodyText: string | null;
}

/** Uspesen odgovor skupaj s podatki o njem. */
export interface ApiResult<T> {
  data: T;
  meta: ResponseMeta;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly title: string;
  readonly detail: string | null;
  readonly fieldErrors: FieldError[];
  /** Sekunde iz glave Retry-After, ce jo je streznik poslal. */
  readonly retryAfterSeconds: number | null;
  readonly meta: ResponseMeta;

  constructor(init: {
    kind: ApiErrorKind;
    title: string;
    detail: string | null;
    fieldErrors?: FieldError[];
    retryAfterSeconds?: number | null;
    meta: ResponseMeta;
  }) {
    super(init.detail ?? init.title);
    this.name = "ApiError";
    this.kind = init.kind;
    this.status = init.meta.status;
    this.title = init.title;
    this.detail = init.detail;
    this.fieldErrors = init.fieldErrors ?? [];
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
    this.meta = init.meta;
  }

  /** Trenutek (Date.now()), do katerega streznik prosi, naj ne ponavljamo zahtevka. */
  get retryAt(): number | null {
    return this.retryAfterSeconds === null
      ? null
      : this.meta.receivedAt + this.retryAfterSeconds * 1000;
  }
}

/** Standardni opisi statusnih kod, ki jih aplikacija lahko prejme. */
const REASON_PHRASES: Record<number, string> = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  412: "Precondition Failed",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
  501: "Not Implemented",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

export function reasonPhrase(status: number | null): string {
  if (status === null) {
    return "No response";
  }
  return REASON_PHRASES[status] ?? (status >= 500 ? "Server Error" : status >= 400 ? "Client Error" : "");
}

/**
 * Retry-After je po standardu lahko stevilo sekund ali datum. Nase storitve posiljajo sekunde,
 * datum pa podpremo, ker bi ga lahko dodal posrednik (npr. ingress v Kubernetesu).
 */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) {
    return null;
  }
  return Math.max(0, Math.ceil((date - now) / 1000));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Iz neznanega JSON-a varno prebere polje errors (seznam {pointer, detail}). */
function readFieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: FieldError[] = [];
  for (const item of value) {
    if (isRecord(item) && typeof item.pointer === "string" && typeof item.detail === "string") {
      result.push({ pointer: item.pointer, detail: item.detail });
    }
  }
  return result;
}

/** Poskusi telo razcleniti kot Problem Details. Vrne null, ce telo ni taksne oblike. */
export function parseProblem(bodyText: string | null): Problem | null {
  if (bodyText === null || bodyText.trim() === "") {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(bodyText);
  } catch {
    return null;
  }
  // Problem mora imeti vsaj naslov ali stevilcni status, sicer je to nek drug JSON.
  if (!isRecord(json) || (typeof json.title !== "string" && typeof json.status !== "number")) {
    return null;
  }
  return {
    type: typeof json.type === "string" ? json.type : "about:blank",
    title: typeof json.title === "string" ? json.title : "",
    status: typeof json.status === "number" ? json.status : 0,
    detail: typeof json.detail === "string" ? json.detail : undefined,
    instance: typeof json.instance === "string" ? json.instance : undefined,
    errors: readFieldErrors(json.errors),
  };
}

/** Iz odgovora z napako (status >= 400) sestavi ApiError. */
export function errorFromResponse(meta: ResponseMeta): ApiError {
  const retryAfterSeconds = parseRetryAfter(meta.headers["retry-after"], meta.receivedAt);
  const problem = parseProblem(meta.bodyText);

  if (meta.source === "proxy") {
    return new ApiError({
      kind: "proxy",
      title: "Backend unreachable",
      detail: problem?.detail ?? "The dev proxy could not reach the service.",
      meta,
    });
  }

  if (problem !== null) {
    return new ApiError({
      kind: "problem",
      title: problem.title !== "" ? problem.title : reasonPhrase(meta.status),
      detail: problem.detail ?? null,
      fieldErrors: problem.errors ?? [],
      retryAfterSeconds,
      meta,
    });
  }

  return new ApiError({
    kind: "http",
    title: reasonPhrase(meta.status),
    detail: null,
    retryAfterSeconds,
    meta,
  });
}

/** Napaka, ko odgovora sploh ni bilo. */
export function networkError(meta: ResponseMeta, cause: unknown): ApiError {
  const message = cause instanceof Error ? cause.message : String(cause);
  return new ApiError({
    kind: "network",
    title: "No response",
    detail: `The request did not reach the server (${message}).`,
    meta,
  });
}

/**
 * Poisce napako za doloceno polje. Storitvi uporabljata kazalce oblike "#/query/latitude",
 * "#/path/noradId" (prva storitev) in "#/minutesBefore" (druga), zato primerjamo zadnji del.
 */
export function fieldErrorFor(error: unknown, field: string): string | null {
  if (!(error instanceof ApiError)) {
    return null;
  }
  const match = error.fieldErrors.find((item) => item.pointer.split("/").pop() === field);
  return match?.detail ?? null;
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
