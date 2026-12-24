/*
 * Kje v aplikaciji je bil uporabnik, preden je odsel na Keycloakovo prijavno stran.
 *
 * Prijava je preusmeritev cele strani: brskalnik aplikacijo zapusti in jo po prijavi nalozi na
 * novo. Keycloak dovoli vrnitev samo na tocen naslov "http://localhost:5173/" (brez query
 * parametrov), zato bi se iskanje, izbrani satelit in izbrani prelet izgubili. Te podatke zato
 * pred odhodom predamo knjiznici OIDC (parameter `state` pri signinRedirect), ta jih shrani v
 * brskalniku in po uspesni prijavi vrne. Mi jih nato obnovimo.
 */
import { readUrlParam } from "@/lib/urlState";
import { useUi, type ReminderDraft } from "@/state/ui";

export interface ReturnState {
  /** window.location.search pred odhodom, npr. "?name=iss&sat=25544". */
  search: string;
  /** Ali je bil odprt predal "My reminders". */
  remindersOpen: boolean;
  /** Prelet, za katerega je uporabnik ravno ustvarjal opomnik. */
  reminderDraft: ReminderDraft | null;
}

/** Posname trenutno stanje tik pred preusmeritvijo. */
export function captureReturnState(): ReturnState {
  const { remindersOpen, reminderDraft } = useUi.getState();
  return { search: window.location.search, remindersOpen, reminderDraft };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseDraft(raw: unknown): ReminderDraft | null {
  if (!isRecord(raw) || !isRecord(raw.request) || !isRecord(raw.pass)) {
    return null;
  }
  const { noradId, satelliteName, request, pass } = raw;
  const { latitude, longitude, altitudeMeters, days } = request;
  const { startTime, endTime, maxElevationDegrees } = pass;
  if (
    typeof noradId !== "number" ||
    typeof satelliteName !== "string" ||
    typeof latitude !== "string" ||
    typeof longitude !== "string" ||
    typeof altitudeMeters !== "string" ||
    typeof days !== "string" ||
    typeof startTime !== "string" ||
    typeof endTime !== "string" ||
    typeof maxElevationDegrees !== "number"
  ) {
    return null;
  }
  return {
    noradId,
    satelliteName,
    request: { latitude, longitude, altitudeMeters, days },
    pass: { startTime, endTime, maxElevationDegrees },
  };
}

/**
 * Preveri obliko shranjenega stanja. Prebrano je iz shrambe brskalnika, zato mu ne zaupamo na
 * slepo: karkoli nepricakovanega zavrzemo in uporabnik pristane na zacetni strani.
 */
export function parseReturnState(raw: unknown): ReturnState | null {
  if (!isRecord(raw) || typeof raw.search !== "string") {
    return null;
  }
  // Sprejmemo samo query del ("" ali "?..."), da shranjena vrednost ne more spremeniti poti.
  if (raw.search !== "" && !raw.search.startsWith("?")) {
    return null;
  }
  return {
    search: raw.search,
    remindersOpen: raw.remindersOpen === true,
    reminderDraft: parseDraft(raw.reminderDraft),
  };
}

/**
 * Obnovi stanje po vrnitvi s Keycloaka. Naslov najprej ocistimo parametrov prijave
 * (code, state, session_state, iss): koda je za enkratno uporabo in po zamenjavi za zetone v
 * naslovni vrstici ali zgodovini brskalnika nima kaj iskati.
 */
export function restoreReturnState(raw: unknown): void {
  const state = parseReturnState(raw);
  window.history.replaceState(null, "", `/${state?.search ?? ""}`);
  // Shramba useUi je izbrani satelit prebrala iz URL-ja ze ob nalaganju modula, ko je bil v
  // naslovu se odgovor Keycloaka. Zato ga po popravku naslova preberemo se enkrat.
  const selectedNoradId = readUrlParam("sat");
  // Dialog za opomnik se izrise v plosci izbranega satelita, zato osnutek velja samo zanj.
  const draft = state?.reminderDraft ?? null;
  const reminderDraft = draft !== null && String(draft.noradId) === selectedNoradId ? draft : null;
  useUi.setState({
    selectedNoradId,
    selectedName: reminderDraft?.satelliteName ?? null,
    remindersOpen: state?.remindersOpen ?? false,
    reminderDraft,
  });
}
