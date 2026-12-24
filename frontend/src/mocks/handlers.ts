/*
 * Mock obeh API-jev za demo nacin in teste (Mock Service Worker).
 *
 * Mock posnema vedenje pravih storitev, kot je razvidno iz njune kode:
 *  - enake statusne kode in Problem Details kot ExceptionMapperji prve storitve,
 *  - enaka poslovna pravila kot ReminderService (5 aktivnih, podvojen prelet, 10 dni,
 *    cas posiljanja v prihodnosti),
 *  - enaka omejitev 20 zahtevkov na minuto kot IPRateLimitFilter.
 * Vsak odgovor nosi glavo X-Satellix-Mock, po kateri vmesnik ve, da podatki niso pravi.
 */
import { delay, http, HttpResponse, passthrough, type HttpHandler, type HttpResponseResolver } from "msw";
import type { components as SatelliteComponents } from "@/api/generated/satellite";
import type { components as NotificationComponents } from "@/api/generated/notification";
import { reasonPhrase, type ApiName, type FieldError } from "@/api/problem";
import { DEMO_TOKEN_UNVERIFIED, DEMO_TOKEN_VERIFIED } from "@/auth/auth";
import { useSettings } from "@/state/settings";
import { CATALOG, catalogSyncedAt, findInCatalog, type CatalogFixture } from "./fixtures";
import { simulatePasses, simulatePositions } from "./simulation";

type SatellitesPage = SatelliteComponents["schemas"]["SatellitesPage"];
type SatelliteDetail = SatelliteComponents["schemas"]["SatelliteDetail"];
type VisualPassesResult = SatelliteComponents["schemas"]["VisualPassesResult"];
type Reminder = NotificationComponents["schemas"]["Reminder"];
type RemindersPage = NotificationComponents["schemas"]["RemindersPage"];

const MOCK_HEADERS = { "X-Satellix-Mock": "1" };

// ---------------------------------------------------------------------------------------
// Odgovori
// ---------------------------------------------------------------------------------------

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...MOCK_HEADERS, ...headers },
  });
}

function problem(
  status: number,
  detail: string,
  options: { errors?: FieldError[]; headers?: Record<string, string> } = {},
): Response {
  const body = {
    type: "about:blank",
    title: reasonPhrase(status),
    status,
    detail,
    ...(options.errors !== undefined && options.errors.length > 0 ? { errors: options.errors } : {}),
  };
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/problem+json", ...MOCK_HEADERS, ...options.headers },
  });
}

/** Sporocila za izsiljene statusne kode (Demo controls -> Force next response). */
const FORCED_DETAILS: Record<number, string> = {
  400: "The request has invalid parameters.",
  404: "The requested resource was not found.",
  409: "The request conflicts with the current state of the resource.",
  422: "The request body has invalid fields.",
  429: "Request budget exceeded. Retry later.",
  500: "An unexpected server error occurred.",
  502: "N2YO returned unexpected response",
  503: "The service is temporarily unavailable.",
};

// ---------------------------------------------------------------------------------------
// Omejitev zahtevkov (posnema IPRateLimitFilter: fiksno okno ene minute, 20 zahtevkov)
// ---------------------------------------------------------------------------------------

const REQUESTS_PER_WINDOW = 20;
const WINDOW_MS = 60_000;

let windowStartedAt = Date.now();
let requestsInWindow = 0;

/** Vrne 0, ce je zahtevek dovoljen, sicer stevilo sekund do konca okna. */
function checkRateLimit(now: number = Date.now()): number {
  if (now - windowStartedAt >= WINDOW_MS) {
    windowStartedAt = now;
    requestsInWindow = 0;
  }
  if (requestsInWindow < REQUESTS_PER_WINDOW) {
    requestsInWindow++;
    return 0;
  }
  return Math.ceil((WINDOW_MS - (now - windowStartedAt)) / 1000);
}

// ---------------------------------------------------------------------------------------
// Skupni ovoj: vir podatkov, zakasnitev, izsiljena koda, omejitev zahtevkov
// ---------------------------------------------------------------------------------------

function guarded(api: ApiName, resolver: HttpResponseResolver): HttpResponseResolver {
  return async (info) => {
    const settings = useSettings.getState();
    const source = api === "satellite" ? settings.satelliteSource : settings.notificationSource;
    // V nacinu "live" mock zahtevka ne obravnava; gre naprej do prave storitve.
    if (source !== "demo") {
      return passthrough();
    }

    // V brskalniku kratka realisticna zakasnitev, da so vidna stanja nalaganja; v testih je takojsnja.
    await delay();

    const forced = settings.forcedStatus;
    if (forced !== null) {
      settings.setForcedStatus(null);
      const headers = forced === 429 || forced === 503 ? { "Retry-After": "20" } : undefined;
      return problem(forced, FORCED_DETAILS[forced] ?? reasonPhrase(forced), { headers });
    }

    if (api === "satellite") {
      const retryAfter = checkRateLimit();
      if (retryAfter > 0) {
        return problem(429, "Request budget exceeded. Retry later.", {
          headers: { "Retry-After": String(retryAfter) },
        });
      }
    }

    return resolver(info);
  };
}

// ---------------------------------------------------------------------------------------
// Preverjanje parametrov (sporocila posnemajo Hibernate Validator v prvi storitvi)
// ---------------------------------------------------------------------------------------

/** Znak, da parametra ni mogoce pretvoriti v stevilo (v storitvi NumberFormatException -> 400). */
const NOT_A_NUMBER = Symbol("not a number");
type Parsed = number | null | typeof NOT_A_NUMBER;

function parseInteger(value: string | null): Parsed {
  if (value === null) {
    return null;
  }
  return /^-?\d+$/.test(value.trim()) ? Number(value) : NOT_A_NUMBER;
}

function parseDecimal(value: string | null): Parsed {
  if (value === null) {
    return null;
  }
  return /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NOT_A_NUMBER;
}

const NUMBER_FORMAT_DETAIL = "Number Format Exception in one or more request parameters";
const INVALID_PARAMETERS_DETAIL = "One or more request parameters are invalid";

function rangeError(pointer: string, value: number, min: number, max?: number): FieldError | null {
  if (value < min) {
    return { pointer, detail: `must be greater than or equal to ${min}` };
  }
  if (max !== undefined && value > max) {
    return { pointer, detail: `must be less than or equal to ${max}` };
  }
  return null;
}

/** Preveri pot /satellites/{noradId}; vrne satelit ali odgovor z napako. */
function resolveSatellite(rawNoradId: string): CatalogFixture | Response {
  const noradId = parseInteger(rawNoradId);
  if (noradId === NOT_A_NUMBER || noradId === null) {
    return problem(400, NUMBER_FORMAT_DETAIL);
  }
  const error = rangeError("#/path/noradId", noradId, 1, 2_147_483_647);
  if (error !== null) {
    return problem(400, INVALID_PARAMETERS_DETAIL, { errors: [error] });
  }
  const satellite = findInCatalog(noradId);
  if (satellite === undefined) {
    return problem(404, `Satellite with norad id ${noradId} not found`);
  }
  return satellite;
}

const CACHE_HEADERS = { "Cache-Control": "public, max-age=60" };

// ---------------------------------------------------------------------------------------
// Satellite Tracking and Prediction API
// ---------------------------------------------------------------------------------------

const listSatellites: HttpResponseResolver = ({ request }) => {
  const params = new URL(request.url).searchParams;
  const noradId = parseInteger(params.get("noradId"));
  const offset = parseInteger(params.get("offset"));
  const limit = parseInteger(params.get("limit"));
  if (noradId === NOT_A_NUMBER || offset === NOT_A_NUMBER || limit === NOT_A_NUMBER) {
    return problem(400, NUMBER_FORMAT_DETAIL);
  }

  const name = params.get("name");
  const sort = params.get("sort") ?? "noradId";
  const effectiveOffset = offset ?? 0;
  const effectiveLimit = limit ?? 20;

  const errors: FieldError[] = [];
  if (noradId !== null) {
    const error = rangeError("#/query/noradId", noradId, 1, 2_147_483_647);
    if (error !== null) errors.push(error);
  }
  if (name !== null && (name.length < 1 || name.length > 32)) {
    errors.push({ pointer: "#/query/name", detail: "size must be between 1 and 32" });
  }
  const offsetError = rangeError("#/query/offset", effectiveOffset, 0);
  if (offsetError !== null) errors.push(offsetError);
  const limitError = rangeError("#/query/limit", effectiveLimit, 1, 100);
  if (limitError !== null) errors.push(limitError);
  if (errors.length > 0) {
    return problem(400, INVALID_PARAMETERS_DETAIL, { errors });
  }

  if (!["noradId", "-noradId", "name", "-name"].includes(sort)) {
    return problem(400, "sort must be one of: noradId, -noradId, name, -name");
  }

  const needle = name?.toLowerCase() ?? null;
  const filtered = CATALOG.filter(
    (item) =>
      (noradId === null || item.noradId === noradId) &&
      (needle === null || item.name.toLowerCase().includes(needle)),
  );

  const descending = sort.startsWith("-");
  const byName = sort.endsWith("name");
  const sorted = [...filtered].sort((a, b) => {
    // NORAD ID je vedno drugi kljuc, da je vrstni red deterministicen (kot v storitvi).
    const primary = byName ? a.name.localeCompare(b.name) : a.noradId - b.noradId;
    const result = primary !== 0 ? primary : a.noradId - b.noradId;
    return descending ? -result : result;
  });

  const items = sorted.slice(effectiveOffset, effectiveOffset + effectiveLimit);
  const end = effectiveOffset + items.length;
  const nextOffset = end < sorted.length ? end : null;

  const page: SatellitesPage = {
    items: items.map((item) => ({ noradId: item.noradId, name: item.name })),
    offset: effectiveOffset,
    limit: effectiveLimit,
    totalItems: sorted.length,
    hasNext: nextOffset !== null,
    nextOffset,
    catalogSyncedAt: catalogSyncedAt(),
  };
  return json(page, 200, CACHE_HEADERS);
};

const getSatellite: HttpResponseResolver = ({ params }) => {
  const satellite = resolveSatellite(String(params.noradId));
  if (satellite instanceof Response) {
    return satellite;
  }
  const detail: SatelliteDetail = {
    noradId: satellite.noradId,
    name: satellite.name,
    internationalDesignator: satellite.internationalDesignator,
    owner: satellite.owner,
    launchDate: satellite.launchDate,
    orbitalPeriodMinutes: satellite.orbitalPeriodMinutes,
  };
  return json(detail, 200, CACHE_HEADERS);
};

const getPositions: HttpResponseResolver = ({ params }) => {
  const satellite = resolveSatellite(String(params.noradId));
  if (satellite instanceof Response) {
    return satellite;
  }
  return json(simulatePositions(satellite), 200, CACHE_HEADERS);
};

const listVisualPasses: HttpResponseResolver = ({ request, params }) => {
  const query = new URL(request.url).searchParams;
  const latitude = parseDecimal(query.get("latitude"));
  const longitude = parseDecimal(query.get("longitude"));
  const altitude = parseDecimal(query.get("altitudeMeters"));
  const days = parseInteger(query.get("days"));
  if (
    latitude === NOT_A_NUMBER ||
    longitude === NOT_A_NUMBER ||
    altitude === NOT_A_NUMBER ||
    days === NOT_A_NUMBER
  ) {
    return problem(400, NUMBER_FORMAT_DETAIL);
  }

  const errors: FieldError[] = [];
  if (latitude === null) {
    errors.push({ pointer: "#/query/latitude", detail: "must not be null" });
  } else {
    const error = rangeError("#/query/latitude", latitude, -90, 90);
    if (error !== null) errors.push(error);
  }
  if (longitude === null) {
    errors.push({ pointer: "#/query/longitude", detail: "must not be null" });
  } else {
    const error = rangeError("#/query/longitude", longitude, -180, 180);
    if (error !== null) errors.push(error);
  }
  const altitudeError = rangeError("#/query/altitudeMeters", altitude ?? 0, -500, 10_000);
  if (altitudeError !== null) errors.push(altitudeError);
  const daysError = rangeError("#/query/days", days ?? 7, 1, 10);
  if (daysError !== null) errors.push(daysError);
  if (errors.length > 0) {
    return problem(400, INVALID_PARAMETERS_DETAIL, { errors });
  }

  const satellite = resolveSatellite(String(params.noradId));
  if (satellite instanceof Response) {
    return satellite;
  }

  const result: VisualPassesResult = {
    passes: simulatePasses(satellite, latitude as number, longitude as number, days ?? 7),
  };
  return json(result, 200, CACHE_HEADERS);
};

// ---------------------------------------------------------------------------------------
// Notification API
// ---------------------------------------------------------------------------------------

const MAX_ACTIVE_REMINDERS = 5;
const MAX_PASS_DAYS = 10;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

let reminders: Reminder[] | null = null;

/** Nekaj zakljucenih opomnikov, da zgodovina v demo nacinu ni prazna. Casi so glede na "zdaj". */
function seedReminders(now: number): Reminder[] {
  const past = (
    daysAgo: number,
    noradId: number,
    satelliteName: string,
    status: Reminder["status"],
    cancellationReason: Reminder["cancellationReason"],
  ): Reminder => {
    const start = now - daysAgo * DAY_MS;
    const minutesBefore = 15;
    return {
      id: crypto.randomUUID(),
      noradId,
      satelliteName,
      latitude: 46.0569,
      longitude: 14.5058,
      altitudeMeters: 295,
      passStartTime: new Date(start).toISOString(),
      passEndTime: new Date(start + 6 * MINUTE_MS).toISOString(),
      maxElevationDegrees: 58.4,
      minutesBefore,
      scheduledAt: new Date(start - minutesBefore * MINUTE_MS).toISOString(),
      status,
      createdAt: new Date(start - 2 * DAY_MS).toISOString(),
      completedAt: new Date(start - (status === "CANCELLED" ? DAY_MS : minutesBefore * MINUTE_MS)).toISOString(),
      cancellationReason,
    };
  };

  return [
    past(1, 25544, "ISS (ZARYA)", "SENT", null),
    past(3, 20580, "HST", "CANCELLED", "USER_REQUESTED"),
    past(5, 44713, "STARLINK-1007", "CANCELLED", "SATELLITE_REMOVED"),
    past(8, 48274, "CSS (TIANHE)", "FAILED", null),
  ];
}

/** Opomniki, ki jim je cas posiljanja minil, postanejo SENT (posnema background worker). */
function currentReminders(now: number = Date.now()): Reminder[] {
  reminders ??= seedReminders(now);
  for (const reminder of reminders) {
    if (reminder.status === "SCHEDULED" && Date.parse(reminder.scheduledAt) <= now) {
      reminder.status = "SENT";
      reminder.completedAt = reminder.scheduledAt;
    }
  }
  return reminders;
}

function isActive(reminder: Reminder): boolean {
  return reminder.status === "SCHEDULED" || reminder.status === "PROCESSING";
}

type Identity = "verified" | "unverified";

/** Prebere "prijavo" iz glave Authorization; null pomeni 401. */
function authenticate(request: Request): Identity | null {
  const header = request.headers.get("Authorization");
  if (header === `Bearer ${DEMO_TOKEN_VERIFIED}`) {
    return "verified";
  }
  if (header === `Bearer ${DEMO_TOKEN_UNVERIFIED}`) {
    return "unverified";
  }
  return null;
}

function unauthorized(): Response {
  return problem(401, "Missing, expired or invalid access token.", {
    headers: { "WWW-Authenticate": "Bearer" },
  });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const createReminder: HttpResponseResolver = async ({ request }) => {
  const identity = authenticate(request);
  if (identity === null) {
    return unauthorized();
  }
  if (identity === "unverified") {
    return problem(403, "Creating a reminder requires a verified email address.");
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return problem(400, "The request body must be a JSON object.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return problem(400, "Malformed JSON request body.");
  }

  // 1. Oblika polj po shemi CreateReminderRequest.
  const errors: FieldError[] = [];
  const requireNumber = (field: string, min: number, max?: number, integer = false) => {
    const value = body[field];
    if (!isFiniteNumber(value) || (integer && !Number.isInteger(value))) {
      errors.push({ pointer: `#/${field}`, detail: integer ? "must be a whole number" : "must be a number" });
      return;
    }
    const error = rangeError(`#/${field}`, value, min, max);
    if (error !== null) errors.push(error);
  };
  requireNumber("noradId", 1, 2_147_483_647, true);
  requireNumber("latitude", -90, 90);
  requireNumber("longitude", -180, 180);
  if (body.altitudeMeters !== undefined) {
    requireNumber("altitudeMeters", -500, 10_000);
  }
  requireNumber("maxElevationDegrees", 0, 90);
  requireNumber("minutesBefore", 1, undefined, true);
  if (typeof body.satelliteName !== "string" || body.satelliteName.trim() === "" || body.satelliteName.length > 100) {
    errors.push({ pointer: "#/satelliteName", detail: "must be 1 to 100 characters and not blank" });
  }
  for (const field of ["passStartTime", "passEndTime"]) {
    const value = body[field];
    if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
      errors.push({ pointer: `#/${field}`, detail: "must be an RFC 3339 date-time" });
    }
  }
  if (errors.length > 0) {
    return problem(422, "The reminder has invalid fields.", { errors });
  }

  // 2. Poslovna pravila v istem vrstnem redu kot ReminderService.calculateScheduledAt.
  const now = Date.now();
  const passStart = Date.parse(body.passStartTime as string);
  const passEnd = Date.parse(body.passEndTime as string);
  const minutesBefore = body.minutesBefore as number;

  if (passEnd <= passStart) {
    return problem(422, "The pass must end after it starts", {
      errors: [{ pointer: "#/passEndTime", detail: "Must be later than passStartTime." }],
    });
  }
  if (passStart > now + MAX_PASS_DAYS * DAY_MS) {
    return problem(422, `The pass must start within the next ${MAX_PASS_DAYS} days`, {
      errors: [{ pointer: "#/passStartTime", detail: `Must be within ${MAX_PASS_DAYS} days from now.` }],
    });
  }
  const scheduledAt = passStart - minutesBefore * MINUTE_MS;
  if (scheduledAt <= now) {
    return problem(422, "The scheduled time must be in the future", {
      errors: [{ pointer: "#/minutesBefore", detail: "Choose a shorter lead time." }],
    });
  }

  const all = currentReminders(now);
  const active = all.filter(isActive);
  if (active.length >= MAX_ACTIVE_REMINDERS) {
    return problem(409, `You can have at most ${MAX_ACTIVE_REMINDERS} active reminders`);
  }

  const altitudeMeters = (body.altitudeMeters as number | undefined) ?? 0;
  // En aktiven opomnik na satelit, tocno lokacijo in tocen zacetek, ne glede na minutesBefore.
  const duplicate = active.some(
    (item) =>
      item.noradId === body.noradId &&
      item.latitude === body.latitude &&
      item.longitude === body.longitude &&
      item.altitudeMeters === altitudeMeters &&
      Date.parse(item.passStartTime) === passStart,
  );
  if (duplicate) {
    return problem(409, "An active reminder already exists for this pass and location");
  }

  const reminder: Reminder = {
    id: crypto.randomUUID(),
    noradId: body.noradId as number,
    satelliteName: body.satelliteName as string,
    latitude: body.latitude as number,
    longitude: body.longitude as number,
    altitudeMeters,
    passStartTime: new Date(passStart).toISOString(),
    passEndTime: new Date(passEnd).toISOString(),
    maxElevationDegrees: body.maxElevationDegrees as number,
    minutesBefore,
    scheduledAt: new Date(scheduledAt).toISOString(),
    status: "SCHEDULED",
    createdAt: new Date(now).toISOString(),
    completedAt: null,
    cancellationReason: null,
  };
  all.push(reminder);

  // 201 Created z glavo Location, kot zahteva pogodba.
  return json(reminder, 201, { Location: `/v1/reminders/${reminder.id}` });
};

const listReminders: HttpResponseResolver = ({ request }) => {
  if (authenticate(request) === null) {
    return unauthorized();
  }

  const params = new URL(request.url).searchParams;
  const scope = params.get("scope") ?? "active";
  const offset = parseInteger(params.get("offset"));
  const limit = parseInteger(params.get("limit"));
  if (offset === NOT_A_NUMBER || limit === NOT_A_NUMBER) {
    return problem(400, NUMBER_FORMAT_DETAIL);
  }
  const effectiveOffset = offset ?? 0;
  const effectiveLimit = limit ?? 20;

  const errors: FieldError[] = [];
  if (scope !== "active" && scope !== "history") {
    errors.push({ pointer: "#/query/scope", detail: "must be one of: active, history" });
  }
  const offsetError = rangeError("#/query/offset", effectiveOffset, 0);
  if (offsetError !== null) errors.push(offsetError);
  const limitError = rangeError("#/query/limit", effectiveLimit, 1, 100);
  if (limitError !== null) errors.push(limitError);
  if (errors.length > 0) {
    return problem(400, INVALID_PARAMETERS_DETAIL, { errors });
  }

  const all = currentReminders();
  const selected =
    scope === "active"
      ? all.filter(isActive).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id))
      : all
          .filter((item) => !isActive(item))
          .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "") || a.id.localeCompare(b.id));

  const items = selected.slice(effectiveOffset, effectiveOffset + effectiveLimit);
  const end = effectiveOffset + items.length;
  const nextOffset = end < selected.length ? end : null;

  const page: RemindersPage = {
    items,
    offset: effectiveOffset,
    limit: effectiveLimit,
    totalItems: selected.length,
    hasNext: nextOffset !== null,
    nextOffset,
  };
  return json(page);
};

/** Poisce opomnik iz poti ali vrne odgovor z napako (400 za neveljaven UUID, 404 ce ga ni). */
function resolveReminder(rawId: string): Reminder | Response {
  if (!UUID_PATTERN.test(rawId)) {
    return problem(400, "reminderId must be a UUID.", {
      errors: [{ pointer: "#/path/reminderId", detail: "must be a valid UUID" }],
    });
  }
  const reminder = currentReminders().find((item) => item.id === rawId);
  if (reminder === undefined) {
    return problem(404, "No reminder with this ID was found for the current user.");
  }
  return reminder;
}

const getReminder: HttpResponseResolver = ({ request, params }) => {
  if (authenticate(request) === null) {
    return unauthorized();
  }
  const reminder = resolveReminder(String(params.reminderId));
  return reminder instanceof Response ? reminder : json(reminder);
};

const cancelReminder: HttpResponseResolver = ({ request, params }) => {
  if (authenticate(request) === null) {
    return unauthorized();
  }
  const reminder = resolveReminder(String(params.reminderId));
  if (reminder instanceof Response) {
    return reminder;
  }
  // Preklicati je mogoce samo opomnik, ki se caka na posiljanje.
  if (reminder.status !== "SCHEDULED") {
    return problem(409, "Only scheduled reminders can be cancelled.");
  }
  reminder.status = "CANCELLED";
  reminder.cancellationReason = "USER_REQUESTED";
  reminder.completedAt = new Date().toISOString();
  return new HttpResponse(null, { status: 204, headers: MOCK_HEADERS });
};

// ---------------------------------------------------------------------------------------
// Registracija poti. Zvezdica na zacetku pomeni katerikoli izvor (localhost:5173, testi ...).
// ---------------------------------------------------------------------------------------

export const handlers: HttpHandler[] = [
  http.get("*/api/satellite/satellites", guarded("satellite", listSatellites)),
  http.get("*/api/satellite/satellites/:noradId", guarded("satellite", getSatellite)),
  http.get("*/api/satellite/satellites/:noradId/positions", guarded("satellite", getPositions)),
  http.get("*/api/satellite/satellites/:noradId/visual-passes", guarded("satellite", listVisualPasses)),
  http.post("*/api/notification/reminders", guarded("notification", createReminder)),
  http.get("*/api/notification/reminders", guarded("notification", listReminders)),
  http.get("*/api/notification/reminders/:reminderId", guarded("notification", getReminder)),
  http.delete("*/api/notification/reminders/:reminderId", guarded("notification", cancelReminder)),
];

/** Ponastavi stanje mocka (opomniki, stevec omejitve). Uporabljajo ga testi med primeri. */
export function resetMockState(): void {
  reminders = null;
  windowStartedAt = Date.now();
  requestsInWindow = 0;
}
