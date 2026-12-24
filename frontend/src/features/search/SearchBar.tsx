/*
 * Iskalnik po katalogu satelitov (GET /satellites), ki plava nad globusom.
 *
 * Vrstica je namenoma mirna: iskanje po imenu in gumb za filtre. Rezultati, filtri in
 * ostevilcenje so v oknu, ki se odpre pod vrstico, da sredina globusa ostane prosta.
 * Tipkovnica: puscici gor/dol izbirata satelit, Enter ga odpre, Escape zapre okno.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CircleAlert, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import type { SatelliteSummary } from "@/api/queries";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { activeFilters } from "./catalogQuery";
import { ResultsPanel } from "./ResultsPanel";
import { FilterChips, SearchFilters } from "./SearchFilters";
import { useCatalogSearch } from "./useCatalogSearch";

const BAR_BORDER = {
  error: "border-err/60",
  warn: "border-warn/60",
  none: "focus-within:border-accent/60",
} as const;

export function SearchBar() {
  const search = useCatalogSearch();
  const { draft, result, editText, apply, arm, clientErrors } = search;
  const clientChecks = useSettings((state) => state.clientChecks);
  const selectedNoradId = useUi((state) => state.selectedNoradId);
  const select = useUi((state) => state.select);

  const [open, setOpen] = useState(false);
  // Ce so filtri ze nastavljeni (npr. iz URL-ja), jih pokazemo takoj, da je jasno, kaj velja.
  const [filtersOpen, setFiltersOpen] = useState(() => activeFilters(draft).length > 0);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Ko fokus vrnemo v iskanje po zaprtju z Escape, se okno ne sme takoj spet odpreti.
  const skipFocusOpen = useRef(false);

  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const filtersId = `${baseId}-filters`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const items = result.data?.data.items ?? [];
  // Indeks omejimo na trenutni seznam, ker se seznam lahko skrajsa (nova stran, nov filter).
  const active = activeIndex < items.length ? activeIndex : -1;
  const nameFeedback = search.feedback("name");
  const filterCount = activeFilters(draft).length;
  // Neveljavnega filtra ne smemo skriti, sicer uporabnik ne bi vedel, zakaj iskanje stoji.
  const filterHasProblem = (["noradId", "sort", "limit", "offset"] as const).some(
    (field) => clientErrors[field] !== null || search.feedback(field).message !== null,
  );
  const showFilters = filtersOpen || filterHasProblem;

  const openPanel = () => {
    // Prvi zahtevek posljemo sele, ko uporabnik iskalnik res odpre (omejitev 20/min).
    arm();
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const choose = (item: SatelliteSummary) => {
    select(String(item.noradId), item.name);
    close();
  };

  const openDirectly = (noradId: string) => {
    select(noradId);
    close();
  };

  // Klik izven iskalnika (npr. na globus) zapre okno z rezultati.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Aktivni satelit pri premikanju s tipkovnico ostane viden v drsnem seznamu.
  useEffect(() => {
    if (active >= 0) {
      document.getElementById(`${baseId}-option-${active}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, baseId]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openPanel();
        return;
      }
      setActiveIndex(Math.min(items.length - 1, active + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(Math.max(0, active - 1));
    } else if (event.key === "Enter") {
      const item = items[active];
      if (open && item !== undefined) {
        event.preventDefault();
        choose(item);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  };

  const tone = nameFeedback.state ?? "none";

  return (
    <div
      ref={rootRef}
      className="relative"
      // Escape iz katerega koli polja v oknu (npr. NORAD ID) zapre okno in vrne fokus v iskanje.
      onKeyDown={(event) => {
        if (event.key === "Escape" && open && event.target !== inputRef.current) {
          // Tipko oznacimo kot porabljeno, da Escape ne zapre se stranske plosce satelita.
          event.preventDefault();
          close();
          skipFocusOpen.current = true;
          inputRef.current?.focus();
          skipFocusOpen.current = false;
        }
      }}
    >
      <div
        className={`glass flex h-11 items-center gap-1 rounded-2xl pl-3.5 pr-1.5 transition-colors ${BAR_BORDER[tone]}`}
      >
        <Search size={16} className="shrink-0 text-ink-faint" aria-hidden />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search satellites by name"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          aria-invalid={nameFeedback.state === "error" ? true : undefined}
          aria-describedby={nameFeedback.message !== null ? `${baseId}-name-message` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search satellites by name"
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] text-ink outline-none placeholder:text-ink-faint focus-visible:outline-none"
          value={draft.name}
          onChange={(event) => {
            editText("name", event.target.value);
            setActiveIndex(-1);
            if (!open) {
              openPanel();
            }
          }}
          onFocus={() => {
            if (!skipFocusOpen.current) {
              openPanel();
            }
          }}
          onClick={openPanel}
          onKeyDown={onKeyDown}
        />
        {result.isFetching && !open && (
          <Loader2 size={14} className="shrink-0 animate-spin text-ink-faint" aria-hidden />
        )}
        {draft.name !== "" && (
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon shrink-0"
            aria-label="Clear name"
            onClick={() => {
              apply({ name: "", offset: "0" });
              inputRef.current?.focus();
            }}
          >
            <X size={14} aria-hidden />
          </button>
        )}
        <span className="mx-0.5 h-5 w-px shrink-0 bg-line" aria-hidden />
        <button
          type="button"
          className={`btn btn-ghost btn-sm shrink-0 ${showFilters && open ? "text-ink" : ""}`}
          aria-expanded={open && showFilters}
          aria-controls={open ? filtersId : undefined}
          onClick={() => {
            if (open && showFilters) {
              setFiltersOpen(false);
            } else {
              setFiltersOpen(true);
              openPanel();
            }
          }}
        >
          <SlidersHorizontal size={14} aria-hidden />
          <span className="hidden sm:inline">Filters</span>
          {filterCount > 0 && (
            <span className="num flex h-4 min-w-4 items-center justify-center rounded-full bg-accent/20 px-1 text-[10px] font-semibold text-accent">
              {filterCount}
            </span>
          )}
        </button>
      </div>

      {open && (
        <div className="glass absolute inset-x-0 top-full z-10 mt-2 flex max-h-[min(72vh,640px)] animate-slide-up flex-col overflow-hidden">
          {nameFeedback.message !== null && (
            <p
              id={`${baseId}-name-message`}
              className={`flex items-center gap-1.5 border-b border-line px-3 py-2 text-[12px] ${
                nameFeedback.state === "warn" ? "text-warn" : "text-err"
              }`}
            >
              <CircleAlert size={13} className="shrink-0" aria-hidden />
              {nameFeedback.message}
            </p>
          )}

          {(showFilters || filterCount > 0 || draft.name !== "") && (
            <div id={filtersId} className="shrink-0 space-y-2.5 border-b border-line px-3 py-3">
              {showFilters && <SearchFilters search={search} clientChecks={clientChecks} idPrefix={baseId} />}
              <FilterChips search={search} />
            </div>
          )}

          <ResultsPanel
            search={search}
            clientChecks={clientChecks}
            selectedNoradId={selectedNoradId}
            activeIndex={active}
            onActiveIndexChange={setActiveIndex}
            onChoose={choose}
            onOpenDirectly={openDirectly}
            listboxId={listboxId}
            optionId={optionId}
          />
        </div>
      )}
    </div>
  );
}
