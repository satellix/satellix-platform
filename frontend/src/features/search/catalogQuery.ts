/*
 * Ciste funkcije za iskanje po katalogu: branje in pisanje URL-ja, preverjanje vnosov in
 * seznam aktivnih filtrov. Brez Reacta, zato jih je lahko razumeti in testirati.
 */
import { DEFAULT_CATALOG_QUERY, type CatalogQuery } from "@/api/queries";
import { readUrlParam, writeUrlParams } from "@/lib/urlState";
import {
  SORT_OPTIONS,
  validateLimit,
  validateName,
  validateNoradIdFilter,
  validateOffset,
  type ValidationResult,
} from "@/lib/validation";

export type CatalogField = keyof CatalogQuery;

/** Imena query parametrov so enaka imenom v pogodbi (GET /satellites). */
export const CATALOG_FIELDS = ["name", "noradId", "sort", "offset", "limit"] as const satisfies readonly CatalogField[];

export function sameQuery(a: CatalogQuery, b: CatalogQuery): boolean {
  return CATALOG_FIELDS.every((field) => a[field] === b[field]);
}

/**
 * Zacetno iskanje iz URL-ja. `fromUrl` pove, ali je bil v URL-ju vsaj en parameter iskanja;
 * takrat je uporabnik iskanje ocitno ze zacel (npr. deljena povezava) in zahtevek posljemo takoj.
 */
export function readCatalogQueryFromUrl(): { query: CatalogQuery; fromUrl: boolean } {
  const query: CatalogQuery = { ...DEFAULT_CATALOG_QUERY };
  let fromUrl = false;
  for (const field of CATALOG_FIELDS) {
    const value = readUrlParam(field);
    if (value !== null) {
      query[field] = value;
      fromUrl = true;
    }
  }
  return { query, fromUrl };
}

/** Privzete vrednosti iz URL-ja izpustimo, da je povezava kratka. Parameter `sat` ni nas. */
export function writeCatalogQueryToUrl(query: CatalogQuery): void {
  const params: Record<string, string | null> = {};
  for (const field of CATALOG_FIELDS) {
    params[field] = query[field] === DEFAULT_CATALOG_QUERY[field] ? null : query[field];
  }
  writeUrlParams(params);
}

export function sortLabel(value: string): string {
  return SORT_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

/** Razvrscanje pogodba omeji na stiri vrednosti; drugo streznik zavrne s 400. */
export function validateSort(value: string): ValidationResult {
  return SORT_OPTIONS.some((option) => option.value === value)
    ? null
    : "Sort must be one of noradId, -noradId, name or -name.";
}

export type CatalogErrors = Record<CatalogField, ValidationResult>;

/**
 * Napake odjemalca za vsa polja. Prazen offset ali limit je veljaven, ker sta neobvezna:
 * prazen parameter se ne poslje in streznik uporabi privzeto vrednost.
 */
export function validateCatalogQuery(query: CatalogQuery): CatalogErrors {
  return {
    name: validateName(query.name),
    noradId: validateNoradIdFilter(query.noradId),
    sort: validateSort(query.sort),
    offset: query.offset.trim() === "" ? null : validateOffset(query.offset),
    limit: query.limit.trim() === "" ? null : validateLimit(query.limit),
  };
}

export function hasErrors(errors: CatalogErrors): boolean {
  return CATALOG_FIELDS.some((field) => errors[field] !== null);
}

export interface ActiveFilter {
  field: CatalogField;
  label: string;
}

/**
 * Filtri, ki se razlikujejo od privzetih, za prikaz kot odstranljive oznake.
 * Imena ne stejemo, ker je ze vidno v glavnem polju, offset pa je ostevilcenje in ne filter.
 */
export function activeFilters(query: CatalogQuery): ActiveFilter[] {
  const filters: ActiveFilter[] = [];
  if (query.noradId !== DEFAULT_CATALOG_QUERY.noradId) {
    filters.push({ field: "noradId", label: `NORAD ID ${query.noradId}` });
  }
  if (query.sort !== DEFAULT_CATALOG_QUERY.sort) {
    filters.push({ field: "sort", label: `Sort: ${sortLabel(query.sort)}` });
  }
  if (query.limit !== DEFAULT_CATALOG_QUERY.limit) {
    filters.push({ field: "limit", label: query.limit === "" ? "Default page size" : `${query.limit} per page` });
  }
  return filters;
}
