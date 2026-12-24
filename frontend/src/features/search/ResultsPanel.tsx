/*
 * Vsebina spustnega okna iskalnika: znacka zadnjega odgovora, seznam satelitov (listbox),
 * stanja nalaganja, praznega rezultata in napake ter ostevilcenje strani.
 */
import { Ban, Check, Clock, ExternalLink, Loader2, SatelliteDish, SearchX } from "lucide-react";
import type { SatelliteSummary } from "@/api/queries";
import { Pagination } from "@/components/Pagination";
import { formatDateTime, formatRelative } from "@/lib/format";
import { ProblemCard } from "@/features/status/ProblemCard";
import { ResponseBadge } from "@/features/status/StatusBadge";
import type { CatalogSearch } from "./useCatalogSearch";

interface ResultsPanelProps {
  search: CatalogSearch;
  clientChecks: boolean;
  selectedNoradId: string | null;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onChoose: (item: SatelliteSummary) => void;
  onOpenDirectly: (noradId: string) => void;
  listboxId: string;
  optionId: (index: number) => string;
}

export function ResultsPanel({
  search,
  clientChecks,
  selectedNoradId,
  activeIndex,
  onActiveIndexChange,
  onChoose,
  onOpenDirectly,
  listboxId,
  optionId,
}: ResultsPanelProps) {
  const { result, blocked, query, draft, apply } = search;
  const page = result.data?.data;
  // Ob napaki podatkov ni, zato statusno kodo vzamemo iz napake.
  const meta = result.error?.meta ?? result.data?.meta ?? null;
  // isLoading = prvo nalaganje brez podatkov za prikaz; isFetching s podatki = osvezevanje.
  const updating = result.isFetching && page !== undefined && !blocked;
  const directId = draft.noradId.trim();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="section-title">Catalog</span>
        {meta !== null && !blocked && <ResponseBadge meta={meta} />}
        {updating && (
          <span className="flex items-center gap-1 text-[11px] text-ink-faint">
            <Loader2 size={12} className="animate-spin" aria-hidden />
            Updating…
          </span>
        )}
        <span className="sr-only" aria-live="polite">
          {announcement(search)}
        </span>
        {directId !== "" && (
          <button
            type="button"
            className="btn btn-sm ml-auto"
            // Ob vklopljenem preverjanju neveljavnega ID-ja ne posljemo; ob izklopljenem ga,
            // da streznik odgovori s 400.
            disabled={clientChecks && search.clientErrors.noradId !== null}
            onClick={() => onOpenDirectly(directId)}
            title="Opens the satellite without the list. An unknown ID answers 404."
          >
            <ExternalLink size={13} aria-hidden />
            <span className="max-w-[140px] truncate">Open #{directId} directly</span>
          </button>
        )}
      </div>

      {/* Tanka crta med osvezevanjem: stari seznam ostane viden, da ne utripa. */}
      <div className="h-px shrink-0 bg-line">
        {updating && <div className="h-px w-1/3 animate-pulse bg-accent" />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {blocked ? (
          <BlockedState />
        ) : result.error !== null ? (
          <div className="p-3">
            <ProblemCard
              error={result.error}
              heading="Could not load the catalog"
              onRetry={() => void result.refetch()}
              retrying={result.isFetching}
            />
          </div>
        ) : result.isLoading ? (
          <SkeletonRows />
        ) : page === undefined ? null : page.items.length === 0 ? (
          <EmptyState
            name={query.name}
            noradId={query.noradId}
            pastEnd={page.totalItems > 0}
            onFirstPage={() => apply({ offset: "0" })}
          />
        ) : (
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Satellites"
            className={`py-1 transition-opacity ${updating ? "opacity-60" : ""}`}
          >
            {page.items.map((item, index) => (
              <ResultOption
                key={item.noradId}
                item={item}
                id={optionId(index)}
                active={index === activeIndex}
                selected={String(item.noradId) === selectedNoradId}
                needle={query.name}
                onHover={() => onActiveIndexChange(index)}
                onChoose={() => onChoose(item)}
              />
            ))}
          </ul>
        )}
      </div>

      {page !== undefined && !blocked && result.error === null && (
        <div className="shrink-0 space-y-1.5 border-t border-line px-3 py-2">
          <Pagination
            // Vrednosti iz odgovora, ne iz vnosnih polj: ta so lahko ob izklopljenem preverjanju "abc".
            offset={page.offset}
            limit={page.limit}
            totalItems={page.totalItems}
            itemsOnPage={page.items.length}
            hasNext={page.hasNext}
            nextOffset={page.nextOffset}
            onOffsetChange={(offset) => apply({ offset: String(offset) })}
            disabled={result.isFetching}
            noun="satellites"
          />
          <p
            className="flex items-center gap-1 text-[11px] text-ink-faint"
            title={`Last catalog import: ${formatDateTime(page.catalogSyncedAt)}`}
          >
            <Clock size={11} aria-hidden />
            Catalog synced {formatRelative(page.catalogSyncedAt)}
          </p>
        </div>
      )}
    </div>
  );
}

/** Kratko besedilo za bralnik zaslona, ko se stanje iskanja spremeni. */
function announcement(search: CatalogSearch): string {
  const { result, blocked } = search;
  if (blocked) {
    return "Search not sent. Fix the highlighted filter.";
  }
  if (result.error !== null) {
    return `Error ${result.error.status ?? "without a response"}: ${result.error.title}`;
  }
  if (result.isLoading) {
    return "Loading satellites";
  }
  const page = result.data?.data;
  if (page !== undefined && page.items.length === 0) {
    return "No satellites match";
  }
  return "";
}

function ResultOption({
  item,
  id,
  active,
  selected,
  needle,
  onHover,
  onChoose,
}: {
  item: SatelliteSummary;
  id: string;
  active: boolean;
  selected: boolean;
  needle: string;
  onHover: () => void;
  onChoose: () => void;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      // Klik ne sme vzeti fokusa iskalnemu polju, sicer bi tipkovnica izgubila mesto v seznamu.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={onHover}
      onClick={onChoose}
      className={`mx-1 flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${
        active ? "bg-white/[0.07]" : ""
      }`}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
          selected ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-space-800 text-ink-faint"
        }`}
      >
        {selected ? <Check size={14} aria-hidden /> : <SatelliteDish size={14} aria-hidden />}
      </span>
      <span className={`min-w-0 flex-1 truncate text-[13px] font-medium ${selected ? "text-accent" : "text-ink"}`}>
        <HighlightedName name={item.name} needle={needle} />
        {selected && <span className="sr-only"> (currently open)</span>}
      </span>
      <span className="num shrink-0 text-[12px] text-ink-dim">#{item.noradId}</span>
    </li>
  );
}

/** Oznaci del imena, ki se ujema z iskanim besedilom, da je jasno, zakaj je satelit v seznamu. */
function HighlightedName({ name, needle }: { name: string; needle: string }) {
  const index = needle.trim() === "" ? -1 : name.toLowerCase().indexOf(needle.toLowerCase());
  if (index === -1) {
    return <>{name}</>;
  }
  return (
    <>
      {name.slice(0, index)}
      <mark className="rounded-sm bg-accent/20 text-inherit">{name.slice(index, index + needle.length)}</mark>
      {name.slice(index + needle.length)}
    </>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-1 px-1 py-1" aria-hidden data-testid="catalog-skeleton">
      {[68, 52, 74, 46, 60, 56].map((width) => (
        <div key={width} className="flex items-center gap-3 px-2.5 py-2">
          <div className="skeleton h-7 w-7 rounded-lg" />
          <div className="skeleton h-3.5" style={{ width: `${width}%` }} />
          <div className="skeleton ml-auto h-3.5 w-12" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  name,
  noradId,
  pastEnd,
  onFirstPage,
}: {
  name: string;
  noradId: string;
  pastEnd: boolean;
  onFirstPage: () => void;
}) {
  if (pastEnd) {
    return (
      <div className="px-4 py-6 text-center">
        <SearchX size={22} className="mx-auto text-ink-faint" aria-hidden />
        <p className="mt-2 text-[13px] text-ink">This page is past the last result.</p>
        <button type="button" className="btn btn-sm mt-3" onClick={onFirstPage}>
          Go to first page
        </button>
      </div>
    );
  }
  const parts: string[] = [];
  if (name.trim() !== "") {
    parts.push(`a name containing “${name}”`);
  }
  if (noradId.trim() !== "") {
    parts.push(`NORAD ID ${noradId}`);
  }
  return (
    <div className="px-4 py-6 text-center">
      <SearchX size={22} className="mx-auto text-ink-faint" aria-hidden />
      <p className="mt-2 text-[13px] text-ink">
        {parts.length > 0 ? `No active satellites with ${parts.join(" and ")}.` : "No active satellites match."}
      </p>
      <p className="mx-auto mt-1 max-w-[380px] text-[12px] text-ink-dim">
        {noradId.trim() !== ""
          ? "A filtered list answers 200 even when nothing matches. Use “Open directly” to ask for this ID and see a 404 if it does not exist."
          : "Try a shorter name or clear the filters."}
      </p>
    </div>
  );
}

function BlockedState() {
  return (
    <div className="px-4 py-6 text-center">
      <Ban size={22} className="mx-auto text-err" aria-hidden />
      <p className="mt-2 text-[13px] font-medium text-ink">Request not sent</p>
      <p className="mx-auto mt-1 max-w-[380px] text-[12px] text-ink-dim">
        Client-side checks stopped this search. Fix the highlighted filter, or turn checks off in Demo controls
        to send it anyway and see the server's 400.
      </p>
    </div>
  );
}
