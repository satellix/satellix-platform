/*
 * Geometrija na krogli: pretvorba zemljepisnih koordinat v 3D tocke, interpolacija sledi
 * in polozaj Sonca. Funkcije so ciste (brez Reacta in three.js), zato jih je lahko testirati.
 */

/** Tocka ali smer v prostoru: [x, y, z]. */
export type Vec3 = [number, number, number];

export interface LatLon {
  latitude: number;
  longitude: number;
}

export const EARTH_RADIUS_KM = 6371;
/** Polmer Zemlje v enotah 3D prizora. */
export const GLOBE_RADIUS = 1;
/** Razmik med tockami sledi, kot ga doloca pogodba (N2YOClient.TRAJECTORY_STEP_SECONDS). */
export const TRACK_STEP_SECONDS = 10;
/** Geostacionarna visina; uporabljena za merilo visin. */
export const GEO_ALTITUDE_KM = 35_786;

const DEG = Math.PI / 180;

/**
 * Zemljepisne koordinate -> tocka na krogli.
 *
 * Os Y kaze proti severnemu polu. Dolzina 0° lezi na osi +X, vzhod pa je v smeri -Z.
 * Predznak pri Z ni poljuben: ujema se z nacinom, kako three.js SphereGeometry napne
 * ekvirektangularno teksturo, zato tocka (46°, 14.5°) res pade na Slovenijo na sliki.
 */
export function latLonToVec3(latitude: number, longitude: number, radius: number = GLOBE_RADIUS): Vec3 {
  const lat = latitude * DEG;
  const lon = longitude * DEG;
  return [
    radius * Math.cos(lat) * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * Math.cos(lat) * Math.sin(lon),
  ];
}

/** Obratna pretvorba: tocka v prostoru -> zemljepisne koordinate (dolzina v [-180, 180]). */
export function vec3ToLatLon(point: Vec3): LatLon {
  const [x, y, z] = point;
  const radius = Math.hypot(x, y, z);
  if (radius === 0) {
    return { latitude: 0, longitude: 0 };
  }
  return {
    latitude: Math.asin(Math.max(-1, Math.min(1, y / radius))) / DEG,
    longitude: Math.atan2(-z, x) / DEG,
  };
}

export function normalize(vector: Vec3): Vec3 {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  return length === 0 ? [1, 0, 0] : [vector[0] / length, vector[1] / length, vector[2] / length];
}

export function scale(vector: Vec3, factor: number): Vec3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Kot med dvema smerema v stopinjah. */
export function angularDistanceDeg(a: Vec3, b: Vec3): number {
  const cosine = Math.max(-1, Math.min(1, dot(normalize(a), normalize(b))));
  return Math.acos(cosine) / DEG;
}

/**
 * Sfericna linearna interpolacija med enotskima vektorjema (t = 0 -> a, t = 1 -> b).
 *
 * Interpoliramo vektorje in ne zemljepisne dolzine, ker bi pri prehodu cez ±180° (npr. iz 179°
 * v -179°) povprecje dolzin dalo 0° in bi satelit "skocil" cez pol sveta.
 */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const cosine = Math.max(-1, Math.min(1, dot(a, b)));
  const angle = Math.acos(cosine);
  // Ce tocki skoraj sovpadata (npr. geostacionarni satelit), bi delili s sin(0) = 0.
  if (angle < 1e-6) {
    return a;
  }
  const sine = Math.sin(angle);
  const weightA = Math.sin((1 - t) * angle) / sine;
  const weightB = Math.sin(t * angle) / sine;
  return normalize([
    a[0] * weightA + b[0] * weightB,
    a[1] * weightA + b[1] * weightB,
    a[2] * weightA + b[2] * weightB,
  ]);
}

/**
 * Visina satelita nad povrsjem v enotah prizora, v stisnjenem (nelinearnem) merilu.
 *
 * V pravem merilu bi bila ISS (415 km) komaj 6,5 % polmera nad tlemi, geostacionarni sateliti
 * pa 5,6 polmera stran, torej dalec izven pogleda. Potencna funkcija nizke orbite dvigne,
 * visoke pa pribliza, vrstni red visin pa ostane pravilen. Vmesnik to oznaci kot "not to scale".
 */
export function visualAltitude(altitudeKm: number): number {
  const clamped = Math.max(0, altitudeKm);
  return Math.max(0.05, 0.9 * Math.pow(clamped / GEO_ALTITUDE_KM, 0.45));
}

/** Polmer (od sredisca globusa), na katerem narisemo satelit z dano visino. */
export function visualRadius(altitudeKm: number): number {
  return GLOBE_RADIUS + visualAltitude(altitudeKm);
}

/** Sled satelita, pripravljena za risanje in animacijo. */
export interface Track {
  /** Enotski vektorji tock pod satelitom: trenutna pozicija in nato prihodnje tocke. */
  points: Vec3[];
  /** Enake tocke kot zemljepisne koordinate. */
  coordinates: LatLon[];
  altitudeKm: number;
  /** Trajanje sledi v sekundah: (stevilo tock - 1) * 10; najvec 290. */
  durationSeconds: number;
  /** Kotna dolzina sledi v stopinjah (vsota kotov med sosednjimi tockami). */
  extentDeg: number;
  /** Cas, ki ga predstavlja prva tocka (currentPosition.timestamp). */
  startTimestamp: string;
}

/** Oblika odgovora GET /satellites/{noradId}/positions, kolikor je tukaj potrebujemo. */
export interface PositionsLike {
  currentPosition: { timestamp: string; latitude: number; longitude: number; altitudeKm: number };
  trajectory: { latitude: number; longitude: number }[];
}

/**
 * Iz odgovora sestavi sled. Pogodba pravi, da trajectory NE vsebuje trenutne pozicije,
 * zato jo dodamo na zacetek.
 */
export function buildTrack(positions: PositionsLike): Track {
  const coordinates: LatLon[] = [
    { latitude: positions.currentPosition.latitude, longitude: positions.currentPosition.longitude },
    ...positions.trajectory.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
  ];
  const points = coordinates.map((point) => latLonToVec3(point.latitude, point.longitude, 1));

  let extentDeg = 0;
  for (let index = 1; index < points.length; index++) {
    extentDeg += angularDistanceDeg(points[index - 1] as Vec3, points[index] as Vec3);
  }

  return {
    points,
    coordinates,
    altitudeKm: positions.currentPosition.altitudeKm,
    durationSeconds: (points.length - 1) * TRACK_STEP_SECONDS,
    extentDeg,
    startTimestamp: positions.currentPosition.timestamp,
  };
}

/** Sled, krajsa od pol stopinje, je za opazovalca prakticno mirujoca (geostacionarni sateliti). */
export function isStationary(track: Track): boolean {
  return track.extentDeg < 0.5;
}

export interface TrackSample {
  /** Enotski vektor tocke pod satelitom. */
  direction: Vec3;
  latitude: number;
  longitude: number;
  /** Delez opravljene poti, 0..1. */
  progress: number;
  /** true, ko je satelit prisel do konca sledi. */
  finished: boolean;
}

/** Polozaj satelita na sledi po elapsedSeconds sekundah od zacetka. */
export function sampleTrack(track: Track, elapsedSeconds: number): TrackSample {
  const first = track.points[0] ?? ([1, 0, 0] as Vec3);
  if (track.points.length < 2 || track.durationSeconds === 0) {
    const position = vec3ToLatLon(first);
    return { direction: first, ...position, progress: 1, finished: true };
  }

  const clamped = Math.max(0, Math.min(track.durationSeconds, elapsedSeconds));
  const exact = clamped / TRACK_STEP_SECONDS;
  const index = Math.min(track.points.length - 2, Math.floor(exact));
  const direction = slerp(
    track.points[index] as Vec3,
    track.points[index + 1] as Vec3,
    exact - index,
  );
  const position = vec3ToLatLon(direction);
  return {
    direction,
    ...position,
    progress: clamped / track.durationSeconds,
    finished: elapsedSeconds >= track.durationSeconds,
  };
}

/** Sekunde od prejema odgovora; po tem casu animiramo satelit vzdolz sledi. */
export function elapsedSince(receivedAt: number, now: number = Date.now()): number {
  return Math.max(0, (now - receivedAt) / 1000);
}

/**
 * Smer proti Soncu (tocka, nad katero je Sonce v zenitu) za dani cas.
 * Priblizek zadostuje za prikaz meje med dnevom in nocjo: deklinacija iz dneva v letu,
 * dolzina iz ure UTC (Sonce je ob 12:00 UTC nad dolzino 0°).
 */
export function sunDirection(date: Date = new Date()): Vec3 {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - startOfYear) / 86_400_000;
  const declination = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const longitude = -15 * (utcHours - 12);
  return latLonToVec3(declination, longitude, 1);
}

/** Dolzino spravi v obmocje [-180, 180]. */
export function wrapLongitude(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}
