/*
 * Dodatni filtri iskalnika (NORAD ID, razvrscanje, velikost strani, offset) in oznake
 * aktivnih filtrov.
 *
 * Ob vklopljenem preverjanju so polja omejena na veljavne izbire. Ob izklopljenem sprejmejo
 * karkoli, da lahko na predstavitvi posljemo neveljavno vrednost in pokazemo odgovor 400.
 */
import { X } from "lucide-react";
import { DEFAULT_CATALOG_QUERY } from "@/api/queries";
import { Field, type FieldFeedback } from "@/components/Field";
import { PAGE_SIZES, SORT_OPTIONS } from "@/lib/validation";
import { activeFilters } from "./catalogQuery";
import type { CatalogSearch } from "./useCatalogSearch";

/** Atributi, ki vnosnemu polju povejo stanje preverjanja (barva obrobe in bralnik zaslona). */
function stateProps(id: string, feedback: FieldFeedback) {
  return {
    id,
    "data-state": feedback.state,
    "aria-invalid": feedback.state === "error" ? true : undefined,
    "aria-describedby": feedback.message !== null ? `${id}-message` : undefined,
  };
}

/**
 * Moznosti menija; ce trenutna vrednost (npr. iz URL-ja) ni med njimi, jo dodamo, da je vidna.
 * Ali je veljavna, pove sporocilo pod poljem, zato je oznaka nevtralna.
 */
function withCurrent(options: readonly { value: string; label: string }[], current: string) {
  return options.some((option) => option.value === current)
    ? options
    : [...options, { value: current, label: current === "" ? "(empty)" : current }];
}

interface SearchFiltersProps {
  search: CatalogSearch;
  clientChecks: boolean;
  idPrefix: string;
}

export function SearchFilters({ search, clientChecks, idPrefix }: SearchFiltersProps) {
  const { draft, editText, apply, clientErrors, feedback } = search;
  const ids = {
    noradId: `${idPrefix}-norad`,
    sort: `${idPrefix}-sort`,
    limit: `${idPrefix}-limit`,
    offset: `${idPrefix}-offset`,
  };
  const noradFeedback = feedback("noradId");
  const sortFeedback = feedback("sort");
  const limitFeedback = feedback("limit");
  const offsetFeedback = feedback("offset");
  // Offset je obicajno skrit (zanj skrbi ostevilcenje). Pokazemo ga, ko je preverjanje izklopljeno
  // ali ko je v URL-ju neveljaven, sicer uporabnik ne bi videl, zakaj se iskanje ne poslje.
  const showOffset = !clientChecks || clientErrors.offset !== null || offsetFeedback.message !== null;

  const sizeOptions = withCurrent(
    PAGE_SIZES.map((size) => ({ value: String(size), label: `${size} per page` })),
    draft.limit,
  );

  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <Field label="NORAD ID" htmlFor={ids.noradId} feedback={noradFeedback} className="min-w-[120px] flex-1">
        <input
          {...stateProps(ids.noradId, noradFeedback)}
          className="input num"
          type="text"
          inputMode={clientChecks ? "numeric" : "text"}
          autoComplete="off"
          placeholder="Exact, e.g. 25544"
          value={draft.noradId}
          onChange={(event) => editText("noradId", event.target.value)}
        />
      </Field>

      <Field label="Sort" htmlFor={ids.sort} feedback={sortFeedback} className="w-[136px]">
        <select
          {...stateProps(ids.sort, sortFeedback)}
          className="input cursor-pointer"
          value={draft.sort}
          // Izbira je en premisljen klik, zato velja takoj; nov vrstni red zacne na prvi strani.
          onChange={(event) => apply({ sort: event.target.value, offset: "0" })}
        >
          {withCurrent(SORT_OPTIONS, draft.sort).map((option) => (
            <option key={option.value} value={option.value} className="bg-space-900">
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Page size" htmlFor={ids.limit} feedback={limitFeedback} className={clientChecks ? "w-[128px]" : "w-[112px]"}>
        {clientChecks ? (
          <select
            {...stateProps(ids.limit, limitFeedback)}
            className="input num cursor-pointer"
            value={draft.limit}
            onChange={(event) => apply({ limit: event.target.value, offset: "0" })}
          >
            {sizeOptions.map((option) => (
              <option key={option.value} value={option.value} className="bg-space-900">
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...stateProps(ids.limit, limitFeedback)}
            className="input num"
            type="text"
            autoComplete="off"
            placeholder="20"
            value={draft.limit}
            onChange={(event) => editText("limit", event.target.value)}
          />
        )}
      </Field>

      {showOffset && (
        <Field label="Offset" htmlFor={ids.offset} feedback={offsetFeedback} className="w-[112px]">
          <input
            {...stateProps(ids.offset, offsetFeedback)}
            className="input num"
            type="text"
            autoComplete="off"
            placeholder="0"
            value={draft.offset}
            onChange={(event) => editText("offset", event.target.value)}
          />
        </Field>
      )}
    </div>
  );
}

/** Odstranljive oznake aktivnih filtrov in gumb za ponastavitev vsega. */
export function FilterChips({ search }: { search: CatalogSearch }) {
  const { draft, apply, clearAll } = search;
  const filters = activeFilters(draft);
  if (filters.length === 0 && draft.name === "") {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {draft.name !== "" && (
        <Chip label={`Name contains “${draft.name}”`} onRemove={() => apply({ name: "", offset: "0" })} />
      )}
      {filters.map((filter) => (
        <Chip
          key={filter.field}
          label={filter.label}
          // Odstranjen filter spremeni seznam, zato se vrnemo na prvo stran.
          onRemove={() => apply({ [filter.field]: DEFAULT_CATALOG_QUERY[filter.field], offset: "0" })}
        />
      ))}
      <button type="button" className="btn btn-ghost btn-sm ml-auto h-6 px-2 text-[11px]" onClick={clearAll}>
        Clear all
      </button>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      className="chip max-w-[220px] cursor-pointer border-accent/30 text-ink transition-colors hover:border-accent/60"
      aria-label={`Remove filter: ${label}`}
      title={label}
      onClick={onRemove}
    >
      <span className="truncate">{label}</span>
      <X size={11} className="shrink-0" aria-hidden />
    </button>
  );
}
