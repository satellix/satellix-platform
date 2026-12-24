/*
 * Ostevilcenje strani za sezname iz API-ja (katalog satelitov, opomniki).
 *
 * Obe pogodbi vracata enaka polja: offset, limit, totalItems, hasNext in nextOffset.
 * Gumb "naslednja" uporablja prav hasNext in nextOffset iz odgovora, ne lastnega racuna,
 * ker je streznik vir resnice o tem, ali naslednja stran obstaja.
 */
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { formatInteger } from "@/lib/format";
import { offsetForPage, pageInfo, pageSlots } from "@/lib/pagination";

interface PaginationProps {
  offset: number;
  limit: number;
  totalItems: number;
  /** Stevilo zapisov na trenutni strani (items.length). */
  itemsOnPage: number;
  hasNext: boolean;
  nextOffset: number | null;
  onOffsetChange: (offset: number) => void;
  /** Med nalaganjem nove strani gumbe onemogocimo, da ne sprozimo vec zahtevkov hkrati. */
  disabled?: boolean;
  /** Kaj stejemo, npr. "satellites" ali "reminders". */
  noun?: string;
  className?: string;
}

export function Pagination({
  offset,
  limit,
  totalItems,
  itemsOnPage,
  hasNext,
  nextOffset,
  onOffsetChange,
  disabled = false,
  noun = "results",
  className = "",
}: PaginationProps) {
  const info = pageInfo(offset, limit, totalItems, itemsOnPage);
  const hasPrevious = offset > 0;
  const lastPageOffset = offsetForPage(info.totalPages, limit);

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${className}`}
    >
      <p className="text-[12px] text-ink-dim" aria-live="polite">
        {totalItems === 0 ? (
          `No ${noun}`
        ) : (
          <>
            <span className="num text-ink">
              {formatInteger(info.from)}–{formatInteger(info.to)}
            </span>{" "}
            of <span className="num text-ink">{formatInteger(totalItems)}</span> {noun}
          </>
        )}
      </p>

      {info.totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => onOffsetChange(0)}
            disabled={disabled || !hasPrevious}
            aria-label="First page"
          >
            <ChevronsLeft size={15} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => onOffsetChange(Math.max(0, offset - limit))}
            disabled={disabled || !hasPrevious}
            aria-label="Previous page"
          >
            <ChevronLeft size={15} aria-hidden />
          </button>

          {pageSlots(info.currentPage, info.totalPages).map((slot, index) =>
            slot === "gap" ? (
              <span key={`gap-${index}`} className="w-5 text-center text-ink-faint" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={slot}
                type="button"
                onClick={() => onOffsetChange(offsetForPage(slot, limit))}
                disabled={disabled || slot === info.currentPage}
                aria-label={`Page ${slot}`}
                aria-current={slot === info.currentPage ? "page" : undefined}
                className={`num h-7 min-w-7 cursor-pointer rounded-lg px-1.5 text-[12px] font-medium transition-colors disabled:cursor-default ${
                  slot === info.currentPage
                    ? "bg-accent/15 text-accent ring-1 ring-accent/40"
                    : "text-ink-dim hover:bg-white/5 hover:text-ink"
                }`}
              >
                {slot}
              </button>
            ),
          )}

          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => nextOffset !== null && onOffsetChange(nextOffset)}
            disabled={disabled || !hasNext || nextOffset === null}
            aria-label="Next page"
          >
            <ChevronRight size={15} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => onOffsetChange(lastPageOffset)}
            disabled={disabled || !hasNext}
            aria-label="Last page"
          >
            <ChevronsRight size={15} aria-hidden />
          </button>
        </div>
      )}
    </nav>
  );
}
