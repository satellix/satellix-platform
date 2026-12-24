/*
 * HTTP odjemalca za obe mikrostoritvi.
 *
 * Tipi poti in shem so generirani iz OpenAPI pogodb (npm run gen:api), zato prevajalnik
 * opozori, ce klicemo operacijo ali polje, ki ga pogodba ne pozna. Vsi zahtevki gredo skozi
 * eno funkcijo (instrumentedFetch), ki izmeri trajanje in zapise zahtevek v dnevnik.
 */
import createClient from "openapi-fetch";
import type { paths as SatellitePaths } from "./generated/satellite";
import type { paths as NotificationPaths } from "./generated/notification";
import {
  errorFromResponse,
  networkError,
  reasonPhrase,
  type ApiName,
  type ApiResult,
  type ResponseMeta,
  type ResponseSource,
} from "./problem";
import { getAccessToken } from "@/auth/auth";
import { useRequestLog } from "@/state/requestLog";
import { useRateLimit } from "@/state/rateLimit";

/** Glavi, s katerima mock in dev proxy oznacita svoje odgovore. */
export const MOCK_HEADER = "x-satellix-mock";
export const PROXY_HEADER = "x-satellix-proxy";

/** Glave, ki jih shranimo za prikaz. Ostalih ne potrebujemo. */
const NOTABLE_HEADERS = [
  "content-type",
  "retry-after",
  "cache-control",
  "location",
  "www-authenticate",
] as const;

// Naslov je absoluten, ker Request v testnem okolju (Node) ne sprejme relativnega URL-ja.
const ORIGIN = typeof window === "undefined" ? "http://localhost:5173" : window.location.origin;

export const API_PREFIX: Record<ApiName, string> = {
  satellite: "/api/satellite",
  notification: "/api/notification",
};

/** Podatke o odgovoru hranimo ob objektu Response, da jih unwrap() najde brez ponovnega branja. */
const metaByResponse = new WeakMap<Response, ResponseMeta>();

let nextRequestId = 1;

function pickHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of NOTABLE_HEADERS) {
    const value = headers.get(name);
    if (value !== null) {
      result[name] = value;
    }
  }
  return result;
}

function detectSource(headers: Headers): ResponseSource {
  if (headers.has(MOCK_HEADER)) {
    return "mock";
  }
  if (headers.has(PROXY_HEADER)) {
    return "proxy";
  }
  return "live";
}

function instrumentedFetch(api: ApiName) {
  return async (request: Request): Promise<Response> => {
    const id = `req-${nextRequestId++}`;
    const startedAt = Date.now();
    const started = performance.now();
    const parsedUrl = new URL(request.url);
    const url = parsedUrl.pathname + parsedUrl.search;
    const method = request.method.toUpperCase();
    const requestBody = method === "GET" || method === "DELETE" ? null : await request.clone().text();
    const log = useRequestLog.getState();

    log.start({
      id,
      api,
      method,
      url,
      startedAt,
      state: "pending",
      status: null,
      statusText: "",
      durationMs: null,
      source: null,
      headers: {},
      requestBody,
      responseBody: null,
      errorMessage: null,
    });

    let response: Response;
    try {
      // globalThis.fetch beremo ob klicu, ker ga MSW v testih zamenja sele ob zagonu streznika.
      response = await globalThis.fetch(request);
    } catch (cause) {
      const durationMs = Math.round(performance.now() - started);
      // Prekinjen zahtevek (npr. uporabnik tipka naprej) ni napaka, zato ga samo oznacimo.
      if (cause instanceof DOMException && cause.name === "AbortError") {
        log.finish(id, { state: "aborted", durationMs, statusText: "Aborted" });
        throw cause;
      }
      const meta: ResponseMeta = {
        api,
        method,
        url,
        status: null,
        statusText: reasonPhrase(null),
        durationMs,
        source: "live",
        receivedAt: Date.now(),
        headers: {},
        bodyText: null,
      };
      const error = networkError(meta, cause);
      log.finish(id, {
        state: "network-error",
        durationMs,
        statusText: meta.statusText,
        errorMessage: error.detail,
      });
      throw error;
    }

    const durationMs = Math.round(performance.now() - started);
    // Telo preberemo iz kopije, ker ga lahko vsak odgovor prebere samo enkrat.
    const text = await response.clone().text();
    const meta: ResponseMeta = {
      api,
      method,
      url,
      status: response.status,
      statusText: response.statusText !== "" ? response.statusText : reasonPhrase(response.status),
      durationMs,
      source: detectSource(response.headers),
      receivedAt: Date.now(),
      headers: pickHeaders(response.headers),
      bodyText: text === "" ? null : text,
    };
    metaByResponse.set(response, meta);

    log.finish(id, {
      state: "done",
      status: meta.status,
      statusText: meta.statusText,
      durationMs,
      source: meta.source,
      headers: meta.headers,
      responseBody: meta.bodyText,
    });

    return response;
  };
}

export const satelliteApi = createClient<SatellitePaths>({
  baseUrl: ORIGIN + API_PREFIX.satellite,
  fetch: instrumentedFetch("satellite"),
});

export const notificationApi = createClient<NotificationPaths>({
  baseUrl: ORIGIN + API_PREFIX.notification,
  fetch: instrumentedFetch("notification"),
});

// Notification API zahteva prijavo. Zeton dodamo na enem mestu; ce ga ni, glave ne posljemo
// in storitev odgovori s 401, kar vmesnik tudi prikaze.
notificationApi.use({
  async onRequest({ request }) {
    const token = await getAccessToken();
    if (token !== null) {
      request.headers.set("Authorization", `Bearer ${token}`);
    }
    return request;
  },
});

interface FetchOutcome<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Rezultat klica pretvori v ApiResult ali vrze ApiError. Tako React Query pri vsaki napaki
 * (4xx, 5xx, brez odgovora) dobi enak tip napake s statusno kodo in podrobnostmi.
 */
export async function unwrap<T>(call: Promise<FetchOutcome<T>>): Promise<ApiResult<T>> {
  const { data, response } = await call;
  const meta = metaByResponse.get(response);
  if (meta === undefined) {
    throw new Error("Response metadata is missing; the request bypassed instrumentedFetch.");
  }

  if (!response.ok) {
    const error = errorFromResponse(meta);
    // Omejitev zahtevkov velja za celo prvo storitev, zato jo zabelezimo globalno.
    if (meta.status === 429 && meta.api === "satellite" && error.retryAt !== null) {
      useRateLimit.getState().block(error.retryAt);
    }
    throw error;
  }

  return { data: data as T, meta };
}

/**
 * Besedilo iz vnosnega polja pretvori v stevilo, ce je stevilo; sicer ga pusti kot besedilo.
 * Tako lahko ob izklopljenem preverjanju posljemo tudi neveljaven vnos (npr. "abc") in
 * streznik odgovori s 400.
 */
export function rawNumber(value: string): number | string {
  const trimmed = value.trim();
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : trimmed;
}
