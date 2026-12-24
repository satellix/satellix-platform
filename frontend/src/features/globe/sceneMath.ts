/*
 * Majhne ciste funkcije, ki jih uporablja 3D prizor: zgostitev sledi, oddaljenost kamere,
 * krivulja pospesevanja in preverjanje lokacije opazovalca. Brez three.js, da so testljive.
 */
import { GLOBE_RADIUS, slerp, type LatLon, type Vec3 } from "@/lib/geo";
import { validateLatitude, validateLongitude } from "@/lib/validation";

/**
 * Med vsaki sosednji tocki sledi vstavi `steps - 1` vmesnih tock po glavnem krogu.
 *
 * API da tocko na 10 s; ISS v tem casu preleti ~0,7 stopinje, zato bi ravna crta med tockami
 * na krogli rahlo "rezala" ukrivljenost. slerp ostane na krogli in deluje tudi cez 180 deg.
 */
export function densifyPath(points: readonly Vec3[], steps: number): Vec3[] {
  const first = points[0];
  if (first === undefined) {
    return [];
  }
  const result: Vec3[] = [first];
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1] as Vec3;
    const to = points[index] as Vec3;
    for (let step = 1; step <= steps; step++) {
      result.push(slerp(from, to, step / steps));
    }
  }
  return result;
}

/** Enotske vektorje pomnozi s polmerom; rezultat je v obliki, ki jo sprejme drei <Line>. */
export function scalePath(points: readonly Vec3[], radius: number): Vec3[] {
  return points.map((point) => [point[0] * radius, point[1] * radius, point[2] * radius]);
}

/** Najmanjsa in najvecja oddaljenost kamere od sredisca Zemlje (enako kot pri OrbitControls). */
export const CAMERA_MIN_DISTANCE = 1.45;
export const CAMERA_MAX_DISTANCE = 6.5;

/**
 * Oddaljenost kamere, s katere je izbrani satelit lepo viden skupaj s sledjo.
 *
 * Visji satelit -> kamera dlje (sicer bi bil satelit tik pred objektivom). Daljsa sled ->
 * kamera dlje, da je na zaslonu vsa. Vrednosti so izbrane na oko za vidni kot 45 deg:
 * ISS ~3,0, GPS ~3,8, geostacionarni ~4,0.
 */
export function framingDistance(radius: number, extentDeg: number): number {
  const distance = radius * 1.6 + 1.0 + extentDeg * 0.012;
  return Math.min(CAMERA_MAX_DISTANCE - 0.5, Math.max(CAMERA_MIN_DISTANCE + 0.6, distance));
}

/** Krivulja "pocasi - hitro - pocasi" za let kamere (t in rezultat sta v 0..1). */
export function easeInOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2;
}

/**
 * Ali Zemlja zakriva tocko `point` za opazovalca v `eye` (obe v koordinatah prizora)?
 * Preverimo, ali daljica od kamere do tocke seka kroglo s polmerom Zemlje.
 */
export function isHiddenByEarth(eye: Vec3, point: Vec3, radius: number = GLOBE_RADIUS): boolean {
  const dx = point[0] - eye[0];
  const dy = point[1] - eye[1];
  const dz = point[2] - eye[2];
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  if (lengthSquared === 0) {
    return false;
  }
  // Parameter t najblizje tocke daljice srediscu krogle (0 = kamera, 1 = tocka).
  const t = -(eye[0] * dx + eye[1] * dy + eye[2] * dz) / lengthSquared;
  if (t <= 0 || t >= 1) {
    return false;
  }
  const cx = eye[0] + dx * t;
  const cy = eye[1] + dy * t;
  const cz = eye[2] + dz * t;
  return cx * cx + cy * cy + cz * cz < radius * radius;
}

/**
 * Lokacija opazovalca iz besedil obrazca. Polja lahko vsebujejo karkoli (preverjanje na
 * odjemalcu se da izklopiti), zato zebljicek pokazemo le za veljavne vrednosti. Uporabimo
 * ista pravila kot obrazec, da se globus in obrazec nikoli ne razhajata.
 */
export function parseObserverLocation(latitude: string, longitude: string): LatLon | null {
  if (validateLatitude(latitude) !== null || validateLongitude(longitude) !== null) {
    return null;
  }
  return { latitude: Number(latitude.trim()), longitude: Number(longitude.trim()) };
}

/** Koliko segmentov sledi je ze prevozenih pri danem delezu poti (za risanje dveh delov crte). */
export function travelledSegments(progress: number, segmentCount: number): number {
  return Math.min(segmentCount, Math.max(0, Math.floor(progress * segmentCount)));
}
