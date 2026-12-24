/*
 * Stanje iskalnika po katalogu.
 *
 * Locimo dve stanji:
 *  - draft: to, kar je trenutno v vnosnih poljih (spreminja se ob vsaki crki),
 *  - query: potrjeno iskanje, ki doloca kljuc zahtevka in vsebino URL-ja.
 * Tekstovna polja se v query prepisejo sele po premoru v tipkanju, izbire (razvrscanje,
 * velikost strani, menjava strani) pa takoj, ker so en sam premisljen klik.
 */
import { useEffect, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { DEFAULT_CATALOG_QUERY, useSatellitesPage, type CatalogQuery, type SatellitesPage } from "@/api/queries";
import { fieldErrorFor, type ApiError, type ApiResult } from "@/api/problem";
import { fieldFeedback, type FieldFeedback } from "@/components/Field";
import { useSettings } from "@/state/settings";
import {
  hasErrors,
  readCatalogQueryFromUrl,
  sameQuery,
  validateCatalogQuery,
  writeCatalogQueryToUrl,
  type CatalogErrors,
  type CatalogField,
} from "./catalogQuery";

/**
 * Premor v tipkanju, po katerem iskanje posljemo. API dovoli le 20 zahtevkov na minuto,
 * zato ne smemo poslati zahtevka za vsako crko; 450 ms je dovolj kratko, da se rezultat
 * se vedno zdi takojsen, in dovolj dolgo, da obicajno tipkanje ne sprozi vmesnih klicev.
 */
export const SEARCH_DEBOUNCE_MS = 450;

export interface CatalogSearch {
  draft: CatalogQuery;
  query: CatalogQuery;
  result: UseQueryResult<ApiResult<SatellitesPage>, ApiError>;
  /** Ali smo ze smeli poslati prvi zahtevek (iskalnik je bil odprt ali je bil iskalni URL). */
  armed: boolean;
  /** Preverjanje je vklopljeno in vsaj eno polje je neveljavno, zato zahtevka ne posljemo. */
  blocked: boolean;
  clientErrors: CatalogErrors;
  arm: () => void;
  /** Sprememba tekstovnega polja; poslano bo po premoru v tipkanju. */
  editText: (field: CatalogField, value: string) => void;
  /** Sprememba, ki velja takoj (izbira v meniju, menjava strani, odstranitev filtra). */
  apply: (patch: Partial<CatalogQuery>) => void;
  clearAll: () => void;
  feedback: (field: CatalogField) => FieldFeedback;
}

export function useCatalogSearch(): CatalogSearch {
  // URL preberemo v inicializatorju, da se ob vsakem novem priklopu komponente (in v testih)
  // prebere znova, ne pa samo enkrat ob nalaganju modula.
  const [initial] = useState(readCatalogQueryFromUrl);
  const [draft, setDraft] = useState<CatalogQuery>(initial.query);
  const [query, setQuery] = useState<CatalogQuery>(initial.query);
  const [armed, setArmed] = useState(initial.fromUrl);
  const clientChecks = useSettings((state) => state.clientChecks);

  // Ko se tipkanje ustavi, osnutek postane iskanje. Vsaka nova crka prejsnji casovnik preklice.
  useEffect(() => {
    if (sameQuery(draft, query)) {
      return;
    }
    const timer = window.setTimeout(() => setQuery(draft), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, query]);

  // Iskanje hranimo v URL-ju, da ga je mogoce deliti in da prezivi osvezitev strani.
  useEffect(() => {
    writeCatalogQueryToUrl(query);
  }, [query]);

  const clientErrors = validateCatalogQuery(draft);
  // Odlocitev o posiljanju temelji na potrjenem iskanju, ker se poslje prav to.
  const blocked = clientChecks && hasErrors(validateCatalogQuery(query));
  const result = useSatellitesPage(query, { enabled: armed && !blocked });

  const editText = (field: CatalogField, value: string) => {
    // Nov filter da drugacen seznam, zato zacnemo na prvi strani. Offset nastavimo v isti
    // spremembi kot filter, sicer bi pred pravim iskanjem odsel se en odvecen zahtevek.
    setDraft((current) => ({ ...current, [field]: value, offset: field === "offset" ? value : "0" }));
  };

  const apply = (patch: Partial<CatalogQuery>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    setQuery(next);
  };

  const feedback = (field: CatalogField): FieldFeedback => {
    // Napako streznika kazemo le, dokler polje se vsebuje vrednost, ki jo je streznik zavrnil.
    const serverError = draft[field] === query[field] ? fieldErrorFor(result.error, field) : null;
    return fieldFeedback(clientChecks, clientErrors[field], serverError);
  };

  return {
    draft,
    query,
    result,
    armed,
    blocked,
    clientErrors,
    arm: () => setArmed(true),
    editText,
    apply,
    clearAll: () => apply(DEFAULT_CATALOG_QUERY),
    feedback,
  };
}
