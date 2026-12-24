/*
 * React Query kljuke (hooks) za vse operacije obeh pogodb.
 *
 * Pomembne odlocitve:
 *  - Prva storitev dovoli samo 20 zahtevkov na minuto na IP, zato rezultate predpomnimo,
 *    ne ponavljamo samodejno (retry: false, glej main.tsx) in ne osvezujemo ob fokusu okna.
 *  - Vir podatkov (live/demo) je del vsakega kljuca, da se mock in pravi podatki nikoli
 *    ne pomesajo v predpomnilniku.
 *  - Vsaka kljuka vraca ApiResult (podatki + statusna koda in trajanje) ali ApiError.
 */
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { notificationApi, rawNumber, satelliteApi, unwrap } from "./client";
import type { ApiError, ApiResult } from "./problem";
import type { components as SatelliteComponents } from "./generated/satellite";
import type { components as NotificationComponents } from "./generated/notification";
import { useIdentityKey } from "@/auth/identity";
import { useSettings } from "@/state/settings";

export type SatelliteSummary = SatelliteComponents["schemas"]["SatelliteSummary"];
export type SatelliteDetail = SatelliteComponents["schemas"]["SatelliteDetail"];
export type SatellitesPage = SatelliteComponents["schemas"]["SatellitesPage"];
export type SatellitePositions = SatelliteComponents["schemas"]["SatellitePositions"];
export type GeographicPosition = SatelliteComponents["schemas"]["GeographicPosition"];
export type TrajectoryPoint = SatelliteComponents["schemas"]["TrajectoryPoint"];
export type VisualPass = SatelliteComponents["schemas"]["VisualPass"];
export type VisualPassesResult = SatelliteComponents["schemas"]["VisualPassesResult"];

export type Reminder = NotificationComponents["schemas"]["Reminder"];
export type RemindersPage = NotificationComponents["schemas"]["RemindersPage"];
export type ReminderStatus = Reminder["status"];
export type ReminderScope = "active" | "history";

/**
 * Parametri iskanja po katalogu. Vrednosti so besedila, kot jih je vnesel uporabnik, ker jih
 * ob izklopljenem preverjanju posljemo nespremenjene (npr. limit "0" ali noradId "abc").
 */
export interface CatalogQuery {
  name: string;
  noradId: string;
  sort: string;
  offset: string;
  limit: string;
}

export const DEFAULT_CATALOG_QUERY: CatalogQuery = {
  name: "",
  noradId: "",
  sort: "noradId",
  offset: "0",
  limit: "20",
};

/** Parametri napovedi preletov; besedila iz enakega razloga kot pri CatalogQuery. */
export interface PassesRequest {
  latitude: string;
  longitude: string;
  altitudeMeters: string;
  days: string;
}

export interface CreateReminderInput {
  noradId: number;
  satelliteName: string;
  /** Tocno iste vrednosti opazovalca kot pri poizvedbi preletov (pravilo o podvojenih opomnikih). */
  latitude: string;
  longitude: string;
  altitudeMeters: string;
  /** Podatki izbranega preleta, prepisani brez sprememb. */
  passStartTime: string;
  passEndTime: string;
  maxElevationDegrees: number;
  minutesBefore: string;
}

/** Izpusti prazne neobvezne parametre. "name=" bi streznik zavrnil s 400 (minLength 1). */
function compact(params: Record<string, string>): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value.trim() !== "") {
      result[key] = rawNumber(value);
    }
  }
  return result;
}

const MINUTE = 60_000;

export const queryKeys = {
  satellites: (source: string, query: CatalogQuery) => ["satellite", source, "list", query] as const,
  detail: (source: string, noradId: string) => ["satellite", source, "detail", noradId] as const,
  positions: (source: string, noradId: string) => ["satellite", source, "positions", noradId] as const,
  passes: (source: string, noradId: string, request: PassesRequest) =>
    ["satellite", source, "passes", noradId, request] as const,
  reminders: (source: string, identity: string) => ["notification", source, identity, "reminders"] as const,
  reminderPage: (source: string, identity: string, scope: ReminderScope, offset: number, limit: number) =>
    ["notification", source, identity, "reminders", scope, offset, limit] as const,
};

/*
 * Zahtevkov namenoma NE prekinjamo (queryFn ne posreduje AbortSignal-a).
 * Prekinjen zahtevek je streznik ze prejel in ga stel v omejitev 20/min, zato prekinitev nicesar
 * ne prihrani. Ce ga pustimo do konca, odgovor ostane v predpomnilniku in ga lahko uporabimo.
 * Brez tega bi React StrictMode (v razvojnem nacinu vsako komponento priklopi dvakrat) prvi
 * zahtevek prekinil in poslal se enega - ob vsakem nalaganju strani dvojna poraba kvote.
 */

/**
 * readOnly: kljuka samo bere predpomnilnik in sama nikoli ne poslje zahtevka.
 * Uporablja jo globus: zahtevke za izbrani satelit posilja stranska plosca, globus pa rise iste
 * podatke. Tako pozneje nalozeni globus ne ponovi klica, ki se je v plosci ze koncal z napako.
 */
export interface ReaderOptions {
  readOnly?: boolean;
}

/** GET /satellites - stran kataloga. */
export function useSatellitesPage(
  query: CatalogQuery,
  options: { enabled?: boolean } = {},
): UseQueryResult<ApiResult<SatellitesPage>, ApiError> {
  const source = useSettings((state) => state.satelliteSource);
  return useQuery({
    queryKey: queryKeys.satellites(source, query),
    queryFn: () =>
      unwrap<SatellitesPage>(
        satelliteApi.GET("/satellites", {
          // Tipe zaobidemo namenoma: ob izklopljenem preverjanju posiljamo tudi neveljavne vrednosti.
          params: { query: compact({ ...query }) as never },
        }),
      ),
    enabled: options.enabled ?? true,
    // Katalog se sinhronizira enkrat na dan, zato je minuta predpomnjenja varna.
    staleTime: MINUTE,
    // Med menjavo strani ostane prejsnja stran vidna, da seznam ne utripa.
    placeholderData: keepPreviousData,
  });
}

/** GET /satellites/{noradId} - podrobnosti satelita. */
export function useSatelliteDetail(
  noradId: string | null,
  options: ReaderOptions = {},
): UseQueryResult<ApiResult<SatelliteDetail>, ApiError> {
  const source = useSettings((state) => state.satelliteSource);
  return useQuery({
    queryKey: queryKeys.detail(source, noradId ?? ""),
    queryFn: () =>
      unwrap<SatelliteDetail>(
        satelliteApi.GET("/satellites/{noradId}", {
          params: { path: { noradId: rawNumber(noradId ?? "") as never } },
        }),
      ),
    enabled: noradId !== null && options.readOnly !== true,
    staleTime: 5 * MINUTE,
  });
}

/**
 * GET /satellites/{noradId}/positions - trenutna pozicija in sled.
 * Pogodba prepoveduje samodejno osvezevanje, zato podatki nikoli ne zastarajo sami;
 * nov klic sprozi samo gumb Refresh (refetch()).
 */
export function useSatellitePositions(
  noradId: string | null,
  options: ReaderOptions = {},
): UseQueryResult<ApiResult<SatellitePositions>, ApiError> {
  const source = useSettings((state) => state.satelliteSource);
  return useQuery({
    queryKey: queryKeys.positions(source, noradId ?? ""),
    queryFn: () =>
      unwrap<SatellitePositions>(
        satelliteApi.GET("/satellites/{noradId}/positions", {
          params: { path: { noradId: rawNumber(noradId ?? "") as never } },
        }),
      ),
    enabled: noradId !== null && options.readOnly !== true,
    staleTime: Infinity,
    gcTime: 10 * MINUTE,
  });
}

/**
 * GET /satellites/{noradId}/visual-passes - vidni preleti nad opazovalcem.
 * Klic se izvede sele, ko uporabnik pritisne gumb (request !== null).
 */
export function useVisualPasses(
  noradId: string | null,
  request: PassesRequest | null,
): UseQueryResult<ApiResult<VisualPassesResult>, ApiError> {
  const source = useSettings((state) => state.satelliteSource);
  return useQuery({
    queryKey: queryKeys.passes(
      source,
      noradId ?? "",
      request ?? { latitude: "", longitude: "", altitudeMeters: "", days: "" },
    ),
    queryFn: () =>
      unwrap<VisualPassesResult>(
        satelliteApi.GET("/satellites/{noradId}/visual-passes", {
          params: {
            path: { noradId: rawNumber(noradId ?? "") as never },
            query: compact({ ...(request as PassesRequest) }) as never,
          },
        }),
      ),
    enabled: noradId !== null && request !== null,
    staleTime: 5 * MINUTE,
  });
}

/** GET /reminders - moji aktivni opomniki ali zgodovina. */
export function useReminders(
  scope: ReminderScope,
  offset: number,
  limit: number,
  enabled: boolean,
): UseQueryResult<ApiResult<RemindersPage>, ApiError> {
  const source = useSettings((state) => state.notificationSource);
  // Identiteta je del kljuca: po prijavi, odjavi ali menjavi uporabnika se seznam nalozi na novo.
  const identity = useIdentityKey();
  return useQuery({
    queryKey: queryKeys.reminderPage(source, identity, scope, offset, limit),
    queryFn: () =>
      unwrap<RemindersPage>(notificationApi.GET("/reminders", { params: { query: { scope, offset, limit } } })),
    enabled,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });
}

/** POST /reminders - ustvari opomnik za izbrani prelet. Ob uspehu vrne 201 in glavo Location. */
export function useCreateReminder(): UseMutationResult<ApiResult<Reminder>, ApiError, CreateReminderInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) =>
      unwrap<Reminder>(
        notificationApi.POST("/reminders", {
          body: {
            noradId: input.noradId,
            satelliteName: input.satelliteName,
            latitude: rawNumber(input.latitude),
            longitude: rawNumber(input.longitude),
            altitudeMeters: rawNumber(input.altitudeMeters),
            passStartTime: input.passStartTime,
            passEndTime: input.passEndTime,
            maxElevationDegrees: input.maxElevationDegrees,
            minutesBefore: rawNumber(input.minutesBefore),
          } as never,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notification"] });
    },
  });
}

/** DELETE /reminders/{reminderId} - preklice opomnik v stanju SCHEDULED. Ob uspehu vrne 204. */
export function useCancelReminder(): UseMutationResult<ApiResult<undefined>, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reminderId) =>
      unwrap<undefined>(
        notificationApi.DELETE("/reminders/{reminderId}", { params: { path: { reminderId } } }),
      ),
    // Seznam osvezimo tudi po napaki (npr. 409), ker se je stanje opomnika ocitno spremenilo.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["notification"] });
    },
  });
}
