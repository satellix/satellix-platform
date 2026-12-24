/*
 * Preverjanje vnosov na strani odjemalca. Meje so prepisane iz obeh OpenAPI pogodb.
 *
 * Preverjanje je mogoce v vmesniku izklopiti (Demo controls). Takrat funkcije se vedno vrnejo
 * sporocilo, a ga vmesnik pokaze le kot opozorilo in zahtevek vseeno poslje, da streznik
 * odgovori s 400 ali 422.
 */

/** Meje iz pogodb. Ce se pogodba spremeni, se spremeni samo ta objekt. */
export const LIMITS = {
  name: { minLength: 1, maxLength: 32 },
  noradId: { min: 1, max: 2_147_483_647 },
  limit: { min: 1, max: 100 },
  offset: { min: 0 },
  latitude: { min: -90, max: 90 },
  longitude: { min: -180, max: 180 },
  altitudeMeters: { min: -500, max: 10_000 },
  days: { min: 1, max: 10 },
  minutesBefore: { min: 1 },
  /** Prelet se mora zaceti v naslednjih 10 dneh (ReminderService.MAX_PASS_DAYS). */
  maxPassDays: 10,
  /** Najvec aktivnih opomnikov na uporabnika (ReminderService.MAX_ACTIVE_REMINDERS). */
  maxActiveReminders: 5,
} as const;

export const SORT_OPTIONS = [
  { value: "noradId", label: "NORAD ID ↑" },
  { value: "-noradId", label: "NORAD ID ↓" },
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
] as const;

export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** Rezultat preverjanja: null pomeni, da je vrednost veljavna, sicer sporocilo za uporabnika. */
export type ValidationResult = string | null;

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "" || !/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

function validateInteger(value: string, label: string, min: number, max?: number): ValidationResult {
  const number = parseNumber(value);
  if (number === null || !Number.isInteger(number)) {
    return `${label} must be a whole number.`;
  }
  if (number < min) {
    return `${label} must be at least ${min}.`;
  }
  if (max !== undefined && number > max) {
    return `${label} must be at most ${max}.`;
  }
  return null;
}

function validateRange(value: string, label: string, min: number, max: number): ValidationResult {
  const number = parseNumber(value);
  if (number === null) {
    return `${label} must be a number.`;
  }
  if (number < min || number > max) {
    return `${label} must be between ${min} and ${max}.`;
  }
  return null;
}

/** Filter po imenu je neobvezen; prazen je veljaven (parameter se takrat ne poslje). */
export function validateName(value: string): ValidationResult {
  if (value === "") {
    return null;
  }
  if (value.trim() === "") {
    return "Name cannot be only spaces.";
  }
  if (value.length > LIMITS.name.maxLength) {
    return `Name can be at most ${LIMITS.name.maxLength} characters.`;
  }
  return null;
}

/** Filter po NORAD ID je neobvezen; prazen je veljaven. */
export function validateNoradIdFilter(value: string): ValidationResult {
  return value.trim() === "" ? null : validateNoradId(value);
}

export function validateNoradId(value: string): ValidationResult {
  return validateInteger(value, "NORAD ID", LIMITS.noradId.min, LIMITS.noradId.max);
}

export function validateLimit(value: string): ValidationResult {
  return validateInteger(value, "Page size", LIMITS.limit.min, LIMITS.limit.max);
}

export function validateOffset(value: string): ValidationResult {
  return validateInteger(value, "Offset", LIMITS.offset.min);
}

export function validateLatitude(value: string): ValidationResult {
  return validateRange(value, "Latitude", LIMITS.latitude.min, LIMITS.latitude.max);
}

export function validateLongitude(value: string): ValidationResult {
  return validateRange(value, "Longitude", LIMITS.longitude.min, LIMITS.longitude.max);
}

export function validateAltitude(value: string): ValidationResult {
  return validateRange(value, "Altitude", LIMITS.altitudeMeters.min, LIMITS.altitudeMeters.max);
}

export function validateDays(value: string): ValidationResult {
  return validateInteger(value, "Days", LIMITS.days.min, LIMITS.days.max);
}

/**
 * Zamik opomnika: celo stevilo minut, vsaj 1, in cas posiljanja mora biti v prihodnosti
 * (ReminderService.calculateScheduledAt). Koncno preverjanje vedno opravi streznik.
 */
export function validateMinutesBefore(
  value: string,
  passStartTime: string,
  now: number = Date.now(),
): ValidationResult {
  const basic = validateInteger(value, "Minutes", LIMITS.minutesBefore.min);
  if (basic !== null) {
    return basic;
  }
  const scheduledAt = scheduledTime(value, passStartTime);
  if (scheduledAt !== null && scheduledAt.getTime() <= now) {
    return "That reminder time has already passed. Choose fewer minutes.";
  }
  return null;
}

/** Predogled casa posiljanja (zacetek preleta minus zamik); null, ce ga ni mogoce izracunati. */
export function scheduledTime(minutesBefore: string, passStartTime: string): Date | null {
  const minutes = parseNumber(minutesBefore);
  const start = Date.parse(passStartTime);
  if (minutes === null || Number.isNaN(start)) {
    return null;
  }
  return new Date(start - minutes * 60_000);
}

/** Vrne prvo sporocilo o napaki med podanimi rezultati ali null, ce so vsi veljavni. */
export function firstError(...results: ValidationResult[]): ValidationResult {
  return results.find((result) => result !== null) ?? null;
}
