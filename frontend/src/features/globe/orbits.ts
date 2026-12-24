/*
 * Okrasni (izmisljeni) sateliti okoli Zemlje. Niso pravi podatki in ne klicejo API-ja: storitev
 * dovoli le 20 zahtevkov na minuto, zato je "promet" okoli Zemlje izracunan kar v brskalniku.
 *
 * Model je poenostavljen: krozne orbite in tog zasuk ravnine orbite. Pomembno je le, da
 * gibanje izgleda verjetno (nagibi in visine po pravih konstelacijah).
 *
 * Funkcije so ciste (brez Reacta in three.js), zato jih lahko testiramo.
 */
import { EARTH_RADIUS_KM, visualRadius } from "@/lib/geo";

/** Gravitacijski parameter Zemlje (km^3/s^2), potreben za obhodni cas po Keplerju. */
const EARTH_MU = 398_600.4418;
/** Zvezdni dan v sekundah: toliko traja en zasuk Zemlje glede na zvezde. */
const SIDEREAL_DAY_SECONDS = 86_164.1;
/**
 * Pospesitev casa. Pravi satelit v nizki orbiti obkrozi Zemljo v ~95 minutah, kar je na zaslonu
 * prepocasi. Pri faktorju 45 traja obhod ~2 minuti, gibanje je vidno, a se ne utripa.
 */
export const TIME_SCALE = 45;

const DEG = Math.PI / 180;

export type OrbitClass = "leo" | "meo" | "geo";

export interface DummyOrbit {
  orbitClass: OrbitClass;
  altitudeKm: number;
  inclinationDeg: number;
  /** Dolzina dviznega vozla ob casu 0 (kje orbita precka ekvator proti severu). */
  nodeLongitudeDeg: number;
  /** Polozaj na orbiti ob casu 0 (kot od dviznega vozla). */
  phaseDeg: number;
  /** Polmer v prizoru, ze preracunan z visualRadius, da ga ne racunamo vsako slicico. */
  radius: number;
  /** Kotna hitrost po orbiti v rad/s prikaznega casa (ze pospesena). */
  angularSpeed: number;
}

/** Obhodni cas krozne orbite v sekundah (3. Keplerjev zakon). */
export function orbitalPeriodSeconds(altitudeKm: number): number {
  const semiMajorAxis = EARTH_RADIUS_KM + altitudeKm;
  return 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / EARTH_MU);
}

/** Obhodni cas, kot ga vidi uporabnik (pospesen s TIME_SCALE). */
export function visualPeriodSeconds(altitudeKm: number): number {
  return orbitalPeriodSeconds(altitudeKm) / TIME_SCALE;
}

/** Kotna hitrost vrtenja Zemlje v prikaznem casu (rad/s). */
const EARTH_SPIN_SPEED = ((2 * Math.PI) / SIDEREAL_DAY_SECONDS) * TIME_SCALE;

/**
 * Deterministicni generator nakljucnih stevil (mulberry32). Math.random bi ob vsakem nalaganju
 * dal drugo razporeditev; z istim semenom je slika vedno enaka, kar olajsa tudi testiranje.
 */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function createOrbit(
  orbitClass: OrbitClass,
  altitudeKm: number,
  inclinationDeg: number,
  nodeLongitudeDeg: number,
  phaseDeg: number,
): DummyOrbit {
  return {
    orbitClass,
    altitudeKm,
    inclinationDeg,
    nodeLongitudeDeg,
    phaseDeg,
    radius: visualRadius(altitudeKm),
    // Geostacionarna orbita je po definiciji sinhrona z vrtenjem Zemlje. Keplerjev obhod pri
    // zaokrozeni visini se od zvezdnega dne razlikuje za ~20 s, kar bi satelite pocasi premikalo.
    angularSpeed: orbitClass === "geo" ? EARTH_SPIN_SPEED : (2 * Math.PI) / visualPeriodSeconds(altitudeKm),
  };
}

interface ShellSpec {
  orbitClass: OrbitClass;
  /** Stevilo ravnin orbit; sateliti v isti ravnini letijo v "vlaku" kot pri Starlinku. */
  planes: number;
  perPlane: number;
  inclinationDeg: number;
  altitudeKm: [number, number];
}

/*
 * Lupine po vzoru resnicnih konstelacij: Starlink (53 in 70 deg), Iridium/OneWeb (~87 deg),
 * soncno sinhrone orbite (~97 deg, opazovanje Zemlje), GPS (55 deg, 20 200 km).
 */
const SHELLS: ShellSpec[] = [
  { orbitClass: "leo", planes: 18, perPlane: 8, inclinationDeg: 53, altitudeKm: [540, 560] },
  { orbitClass: "leo", planes: 6, perPlane: 7, inclinationDeg: 70, altitudeKm: [565, 575] },
  { orbitClass: "leo", planes: 6, perPlane: 8, inclinationDeg: 87, altitudeKm: [780, 1200] },
  { orbitClass: "leo", planes: 14, perPlane: 4, inclinationDeg: 97.6, altitudeKm: [500, 820] },
  { orbitClass: "meo", planes: 6, perPlane: 4, inclinationDeg: 55, altitudeKm: [20_180, 20_200] },
];

/** Raztreseni sateliti z nakljucnim nagibom (vremenski, znanstveni, stari ...). */
const SCATTERED_LEO = 40;
/** Geostacionarni sateliti na ekvatorju. */
const GEO_COUNT = 32;
const GEO_ALTITUDE_KM = 35_786;

/**
 * Sestavi celotno okrasno konstelacijo. Enako seme -> enaka razporeditev.
 */
export function createDummyConstellation(seed = 2026): DummyOrbit[] {
  const random = createRandom(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const orbits: DummyOrbit[] = [];

  for (const shell of SHELLS) {
    // Zacetni zamik ravnin, da lupine niso poravnane druga z drugo.
    const nodeStart = between(0, 360);
    for (let plane = 0; plane < shell.planes; plane++) {
      const nodeLongitude = nodeStart + (360 / shell.planes) * plane + between(-4, 4);
      const altitude = between(shell.altitudeKm[0], shell.altitudeKm[1]);
      const phaseStart = between(0, 360);
      for (let slot = 0; slot < shell.perPlane; slot++) {
        // Enakomerni razmiki v ravnini z malo suma, da ne izgleda strojno.
        const phase = phaseStart + (360 / shell.perPlane) * slot + between(-6, 6);
        orbits.push(createOrbit(shell.orbitClass, altitude, shell.inclinationDeg, nodeLongitude, phase));
      }
    }
  }

  for (let index = 0; index < SCATTERED_LEO; index++) {
    orbits.push(createOrbit("leo", between(350, 1500), between(28, 65), between(0, 360), between(0, 360)));
  }

  for (let index = 0; index < GEO_COUNT; index++) {
    // Nagib 0, polozaj je kar dolzina nad ekvatorjem (vozel 0 + faza = dolzina).
    orbits.push(createOrbit("geo", GEO_ALTITUDE_KM, 0, 0, between(-180, 180)));
  }

  return orbits;
}

/**
 * Polozaj satelita ob prikaznem casu `timeSeconds` zapise v `target` od indeksa `offset`
 * (x, y, z v koordinatah prizora, enako kot latLonToVec3).
 *
 * Pisemo v podan Float32Array in ne vracamo novega objekta, ker funkcijo klicemo za stotine
 * satelitov v vsaki slicici; nove tabele bi obremenile cistilca pomnilnika.
 *
 * Koordinatni sistem je vezan na Zemljo (Zemlja v prizoru miruje). Ravnina orbite se zato
 * glede na Zemljo pocasi obraca proti zahodu s hitrostjo vrtenja Zemlje. Ravno zato
 * geostacionarni sateliti mirujejo: njihov obhod traja natanko en zvezdni dan.
 */
export function writeOrbitPosition(
  orbit: DummyOrbit,
  timeSeconds: number,
  target: Float32Array,
  offset: number,
): void {
  // Kot od dviznega vozla v ravnini orbite.
  const argument = orbit.phaseDeg * DEG + orbit.angularSpeed * timeSeconds;
  // Vozel se glede na Zemljo premika proti zahodu, ker se Zemlja pod orbito vrti proti vzhodu.
  const node = orbit.nodeLongitudeDeg * DEG - EARTH_SPIN_SPEED * timeSeconds;
  const inclination = orbit.inclinationDeg * DEG;

  // 1) Tocka v ekvatorialni ravnini, ki se giblje proti vzhodu (pri dolzini 90 deg je smer -Z).
  const cosArgument = Math.cos(argument);
  const sinArgument = Math.sin(argument);
  // 2) Nagib: zasuk okoli osi X (smer vozla), da orbita doseze sirino `inclination`.
  const x1 = cosArgument;
  const y1 = sinArgument * Math.sin(inclination);
  const z1 = -sinArgument * Math.cos(inclination);
  // 3) Zasuk okoli osi Y, da vozel pride na pravo zemljepisno dolzino (pozitiven kot = proti vzhodu).
  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  target[offset] = (x1 * cosNode + z1 * sinNode) * orbit.radius;
  target[offset + 1] = y1 * orbit.radius;
  target[offset + 2] = (-x1 * sinNode + z1 * cosNode) * orbit.radius;
}
