/*
 * Poenostavljena simulacija orbit za demo nacin. Namesto N2YO izracunamo krozno orbito iz
 * obhodnega casa in naklona. Rezultat ni napoved, je pa fizikalno smiseln: ISS naredi v
 * 290 sekundah priblizno 18 stopinj poti, geostacionarni satelit pa skoraj miruje.
 */
import type { components } from "@/api/generated/satellite";
import type { CatalogFixture } from "./fixtures";

type SatellitePositions = components["schemas"]["SatellitePositions"];
type VisualPass = components["schemas"]["VisualPass"];

const EARTH_RADIUS_KM = 6371;
/** Gravitacijski parameter Zemlje v km^3/s^2 (za tretji Keplerjev zakon). */
const EARTH_MU = 398_600.4418;
/** Zvezdni dan v sekundah: toliko traja en obrat Zemlje. */
const SIDEREAL_DAY_SECONDS = 86_164;
const DEFAULT_PERIOD_MINUTES = 95;

const DEG = Math.PI / 180;

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function wrapLongitude(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/** Visina krozne orbite iz obhodnega casa: a = (mu * T^2 / 4pi^2)^(1/3). */
export function altitudeFromPeriod(periodMinutes: number): number {
  const periodSeconds = periodMinutes * 60;
  const semiMajorAxis = Math.cbrt((EARTH_MU * periodSeconds ** 2) / (4 * Math.PI ** 2));
  return semiMajorAxis - EARTH_RADIUS_KM;
}

/** Tocka na Zemlji pod satelitom ob casu epochSeconds. */
function groundPoint(satellite: CatalogFixture, epochSeconds: number): { latitude: number; longitude: number } {
  const periodSeconds = (satellite.orbitalPeriodMinutes ?? DEFAULT_PERIOD_MINUTES) * 60;
  const inclination = satellite.inclinationDeg * DEG;
  // Zacetna faza in lega orbite sta izpeljani iz NORAD ID, da ima vsak satelit svojo pot.
  const phase = ((satellite.noradId * 37) % 360) * DEG;
  const ascendingNode = ((satellite.noradId * 73) % 360) * DEG;

  const argument = phase + (2 * Math.PI * epochSeconds) / periodSeconds;
  const latitude = Math.asin(Math.sin(inclination) * Math.sin(argument));
  const inertialLongitude = Math.atan2(Math.cos(inclination) * Math.sin(argument), Math.cos(argument));
  // Zemlja se pod orbito vrti proti vzhodu, zato se sled premika proti zahodu.
  const earthRotation = (2 * Math.PI * epochSeconds) / SIDEREAL_DAY_SECONDS;

  return {
    latitude: round(latitude / DEG, 4),
    longitude: round(wrapLongitude((inertialLongitude + ascendingNode - earthRotation) / DEG), 4),
  };
}

/**
 * Odgovor za GET /satellites/{noradId}/positions: trenutna pozicija in 29 prihodnjih tock
 * na 10 sekund (+10 ... +290 s), natanko kot doloca pogodba.
 */
export function simulatePositions(satellite: CatalogFixture, now: number = Date.now()): SatellitePositions {
  const start = Math.floor(now / 1000);
  const current = groundPoint(satellite, start);
  const trajectory = Array.from({ length: 29 }, (_, index) => groundPoint(satellite, start + (index + 1) * 10));

  return {
    noradId: satellite.noradId,
    currentPosition: {
      timestamp: new Date(start * 1000).toISOString(),
      latitude: current.latitude,
      longitude: current.longitude,
      altitudeKm: round(altitudeFromPeriod(satellite.orbitalPeriodMinutes ?? DEFAULT_PERIOD_MINUTES), 1),
    },
    trajectory,
  };
}

/** Majhen deterministicni generator psevdonakljucnih stevil (mulberry32). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/**
 * Odgovor za GET /satellites/{noradId}/visual-passes.
 *
 * Preleti so izmisljeni, a stabilni: isti satelit, lokacija in dan dajo iste prelete, zato je
 * mogoce pokazati pravilo o podvojenem opomniku (409). Casi so vedno glede na "zdaj", ker bi
 * fiksni datumi iz primerov v pogodbi ze potekli in bi vsak opomnik padel s 422.
 */
export function simulatePasses(
  satellite: CatalogFixture,
  latitude: number,
  longitude: number,
  days: number,
  now: number = Date.now(),
): VisualPass[] {
  const period = satellite.orbitalPeriodMinutes ?? DEFAULT_PERIOD_MINUTES;
  // Visoke orbite (GPS, geostacionarni) s prostim ocesom niso vidne kot prelet.
  if (period > 600) {
    return [];
  }
  // Satelit nikoli ne pride nad kraje, ki so precej severneje ali juzneje od naklona orbite.
  if (Math.abs(latitude) > Math.min(90, satellite.inclinationDeg) + 10) {
    return [];
  }

  const passes: VisualPass[] = [];
  const locationSeed = Math.round(latitude * 100) * 7919 + Math.round(longitude * 100) * 104_729;

  // En prelet se zacne kmalu (cez 12 do 32 minut), da je mogoce pokazati 422 pri predolgem zamiku.
  const soonStart = Math.floor(now / (20 * MINUTE_MS)) * 20 * MINUTE_MS + 32 * MINUTE_MS;
  const soonRandom = seededRandom(satellite.noradId + locationSeed + soonStart / MINUTE_MS);
  passes.push({
    startTime: new Date(soonStart).toISOString(),
    endTime: new Date(soonStart + (3 + Math.floor(soonRandom() * 4)) * MINUTE_MS).toISOString(),
    maxElevationDegrees: round(25 + soonRandom() * 55, 1),
  });

  const today = Math.floor(now / DAY_MS);
  // Lokalni vecer opazovalca v UTC: vsakih 15 stopinj dolzine pomeni eno uro razlike.
  const eveningUtcHour = 18.5 - longitude / 15;

  for (let day = 0; day < days; day++) {
    const random = seededRandom(satellite.noradId + locationSeed + today + day);
    const count = random() < 0.25 ? 0 : random() < 0.6 ? 1 : 2;
    for (let index = 0; index < count; index++) {
      const hour = eveningUtcHour + index * (period / 60) + random() * 1.5;
      const start =
        (today + day) * DAY_MS + Math.round(hour * 60) * MINUTE_MS + Math.floor(random() * 60) * 1000;
      const durationSeconds = 120 + Math.floor(random() * 300);
      const elevation = round(10 + random() * 78, 1);
      if (start > now + 40 * MINUTE_MS && start < now + days * DAY_MS) {
        passes.push({
          startTime: new Date(start).toISOString(),
          endTime: new Date(start + durationSeconds * 1000).toISOString(),
          maxElevationDegrees: elevation,
        });
      }
    }
  }

  return passes.sort((a, b) => a.startTime.localeCompare(b.startTime));
}
