/*
 * Izbira ilustrativnega 3D modela za glavo stranske plosce.
 *
 * API ne pove, kako satelit izgleda, zato model izberemo iz trdo kodiranega seznama: najprej
 * po NORAD ID (znane postaje in teleskop), nato po delih imena. Funkcija je cista in brez
 * three.js, da jo lahko testiramo in uporabimo v delu plosce, ki se nalozi takoj.
 */

export type ModelKind =
  | "iss"
  | "tiangong"
  | "hubble"
  | "starlink"
  | "oneweb"
  | "navigation"
  | "geo-comsat"
  | "earth-observation"
  | "iridium"
  | "cubesat"
  | "generic-a"
  | "generic-b"
  | "generic-c";

/** Kratek opis modela za napis pod sliko (npr. "Illustrative model - ISS"). */
export const MODEL_LABELS: Record<ModelKind, string> = {
  iss: "ISS",
  tiangong: "Tiangong space station",
  hubble: "Hubble Space Telescope",
  starlink: "Starlink",
  oneweb: "OneWeb",
  navigation: "Navigation satellite",
  "geo-comsat": "Geostationary satellite",
  "earth-observation": "Earth-observation satellite",
  iridium: "Iridium",
  cubesat: "CubeSat",
  "generic-a": "Generic satellite",
  "generic-b": "Generic satellite",
  "generic-c": "Generic satellite",
};

/** NORAD ID ima prednost pred imenom, ker se imena v katalogu lahko spremenijo. */
const BY_NORAD_ID: Record<number, ModelKind> = {
  25544: "iss",
  48274: "tiangong",
  20580: "hubble",
};

/*
 * Pravila po imenu, od najbolj do najmanj specificnega. Kratke oznake (ISS, CSS, HST, SES, GPS)
 * iscemo kot cele besede (\b), sicer bi npr. "MISSION" zadel ISS.
 */
const BY_NAME: readonly (readonly [RegExp, ModelKind])[] = [
  [/\bISS\b/, "iss"],
  [/\b(CSS|TIANHE|TIANGONG|WENTIAN|MENGTIAN)\b/, "tiangong"],
  [/\b(HST|HUBBLE)\b/, "hubble"],
  [/^STARLINK/, "starlink"],
  [/^ONEWEB/, "oneweb"],
  [/^IRIDIUM/, "iridium"],
  // GSAT0xxx so sateliti Galileo; indijski komunikacijski GSAT-n so spodaj med geostacionarnimi.
  [/\b(GPS|NAVSTAR|GALILEO|GLONASS|BEIDOU|IRNSS|QZS)\b|^GSAT0/, "navigation"],
  [
    /\b(GOES|METEOSAT|ASTRA|INTELSAT|EUTELSAT|SES|HOTBIRD|INMARSAT|VIASAT|ECHOSTAR|DIRECTV|TDRS|HIMAWARI|ARABSAT|TURKSAT|HISPASAT|TELSTAR)\b|^GSAT-/,
    "geo-comsat",
  ],
  [
    /\b(NOAA|SENTINEL|LANDSAT|TERRA|AQUA|AURA|METOP|JPSS|SUOMI|WORLDVIEW|SPOT|PLEIADES|CBERS|FENGYUN)\b/,
    "earth-observation",
  ],
  [/\b(CUBESAT|TRISAT|NEMO|LEMUR|FLOCK|DOVE|SPIRE)\b|CUBE/, "cubesat"],
];

const GENERIC: readonly ModelKind[] = ["generic-a", "generic-b", "generic-c"];

export function pickModel(noradId: number | null, name: string | null): ModelKind {
  if (noradId !== null) {
    const known = BY_NORAD_ID[noradId];
    if (known !== undefined) {
      return known;
    }
  }

  const upper = (name ?? "").toUpperCase();
  for (const [pattern, kind] of BY_NAME) {
    if (pattern.test(upper)) {
      return kind;
    }
  }

  // Ostanek po deljenju z NORAD ID: isti satelit vedno dobi isti genericni model.
  if (noradId === null || !Number.isInteger(noradId)) {
    return "generic-a";
  }
  return GENERIC[Math.abs(noradId) % GENERIC.length] ?? "generic-a";
}
