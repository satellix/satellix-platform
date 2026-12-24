/*
 * Pravila obrazca za vidne prelete, loceno od prikaza, da jih je lahko testirati in razloziti.
 */
import type { PassesRequest } from "@/api/queries";
import { fieldErrorFor } from "@/api/problem";
import { validateAltitude, validateDays, validateLatitude, validateLongitude, type ValidationResult } from "@/lib/validation";

export type PassField = keyof PassesRequest;

export const PASS_FIELDS: readonly PassField[] = ["latitude", "longitude", "altitudeMeters", "days"];

export const DEFAULT_DAYS = "7";

/** Napake odjemalca za vsa polja; meje so iz pogodbe (lib/validation). */
export function clientErrors(values: PassesRequest): Record<PassField, ValidationResult> {
  return {
    latitude: validateLatitude(values.latitude),
    longitude: validateLongitude(values.longitude),
    altitudeMeters: validateAltitude(values.altitudeMeters),
    days: validateDays(values.days),
  };
}

export function sameRequest(a: PassesRequest, b: PassesRequest): boolean {
  return PASS_FIELDS.every((field) => a[field] === b[field]);
}

/**
 * Napaka streznika za polje (iz Problem.errors[].pointer), a samo dokler je v polju se ista
 * vrednost, kot je bila poslana. Ko jo uporabnik popravi, stara napaka ne velja vec.
 */
export function serverErrorFor(
  error: unknown,
  sent: PassesRequest | null,
  values: PassesRequest,
  field: PassField,
): string | null {
  if (sent === null || sent[field] !== values[field]) {
    return null;
  }
  return fieldErrorFor(error, field);
}
