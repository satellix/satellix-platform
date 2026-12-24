/*
 * Dnevnik zahtevkov v spodnjem levem kotu. Med predstavitvijo je tu vidna vsaka statusna koda,
 * tudi tista, ki je ostali vmesnik ne pokaze (npr. prekinjen zahtevek ali uspesen 200).
 *
 * Vse podkomponente so v tej datoteki, ker je dnevnik ena zakljucena celota.
 */
import { useEffect, useId, useState } from "react";
import { ChevronDown, ChevronUp, Info, Loader2, ScrollText, Trash2 } from "lucide-react";
import { API_PREFIX } from "@/api/client";
import { formatPreciseTime } from "@/lib/format";
import {
  countRecentLiveRequests,
  RATE_LIMIT_PER_MINUTE,
  useRequestLog,
  type RequestLogEntry,
} from "@/state/requestLog";
import { StatusBadge } from "./StatusBadge";

const STORAGE_KEY = "satellix.requestLog.open";

/** Glave, ki jih pokazemo ob razsirjeni vrstici; ostale za predstavitev niso zanimive. */
const SHOWN_HEADERS = ["retry-after", "cache-control", "location", "www-authenticate", "content-type"] as const;

const BUDGET_TOOLTIP =
  "Estimate. The server uses one fixed window; demo responses are not counted.";

function readStoredOpen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // Brskalnik lahko localStorage prepove (zasebni nacin); takrat je dnevnik privzeto zaprt.
    return false;
  }
}

function storeOpen(open: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, open ? "1" : "0");
  } catch {
    // Ce shranjevanje ni mogoce, si stanja preprosto ne zapomnimo.
  }
}

/**
 * Trenutni cas, ki se osvezuje na `intervalMs`. Stevec zahtevkov v zadnji minuti se mora
 * zmanjsevati tudi, ko ni novih zahtevkov, zato ga ne moremo racunati samo ob spremembi dnevnika.
 */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Pot brez predpone dev proxyja: "/api/satellite/satellites?limit=20" -> "/satellites?limit=20". */
function shortPath(entry: RequestLogEntry): string {
  const prefix = API_PREFIX[entry.api];
  return entry.url.startsWith(prefix) ? entry.url.slice(prefix.length) || "/" : entry.url;
}

const API_LABEL: Record<RequestLogEntry["api"], string> = {
  satellite: "Satellite",
  notification: "Reminder",
};

const METHOD_COLOR: Record<string, string> = {
  GET: "text-accent",
  POST: "text-ok",
  DELETE: "text-err",
};

function prettyBody(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

type BudgetLevel = "ok" | "warn" | "err";

/** Rumeno od 75 % porabe naprej, rdece ob dosezeni meji. */
function budgetLevel(used: number): BudgetLevel {
  if (used >= RATE_LIMIT_PER_MINUTE) {
    return "err";
  }
  return used >= RATE_LIMIT_PER_MINUTE * 0.75 ? "warn" : "ok";
}

const BUDGET_BAR: Record<BudgetLevel, string> = {
  ok: "bg-accent",
  warn: "bg-warn",
  err: "bg-err",
};

const BUDGET_TEXT: Record<BudgetLevel, string> = {
  ok: "text-ink",
  warn: "text-warn",
  err: "text-err",
};

function BudgetMeter({ used, className = "" }: { used: number; className?: string }) {
  const level = budgetLevel(used);
  const percent = Math.min(100, (used / RATE_LIMIT_PER_MINUTE) * 100);
  return (
    <div
      role="meter"
      aria-label="Estimated satellite API requests in the last 60 seconds"
      aria-valuemin={0}
      aria-valuemax={RATE_LIMIT_PER_MINUTE}
      aria-valuenow={used}
      className={`h-1 overflow-hidden rounded-full bg-space-600 ${className}`}
    >
      <div className={`h-full rounded-full transition-all ${BUDGET_BAR[level]}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Znacka stanja za eno vrstico: koda odgovora, vrtavka med cakanjem ali oznaka prekinitve. */
function EntryStatus({ entry }: { entry: RequestLogEntry }) {
  if (entry.state === "pending") {
    return (
      <span className="inline-flex h-[22px] items-center gap-1 text-[11px] text-ink-dim">
        <Loader2 size={12} className="animate-spin" aria-hidden />
        Pending
      </span>
    );
  }
  if (entry.state === "aborted") {
    return (
      <span className="chip h-[22px] rounded-md" title="The app cancelled this request before it finished">
        Aborted
      </span>
    );
  }
  // Pri napaki omrezja je status null, StatusBadge takrat pokaze "ERR".
  return <StatusBadge status={entry.status} durationMs={entry.durationMs} source={entry.source} compact />;
}

function EntryDetails({ entry, id }: { entry: RequestLogEntry; id: string }) {
  const headers = SHOWN_HEADERS.flatMap((name) => {
    const value = entry.headers[name];
    return value === undefined ? [] : [[name, value] as const];
  });

  return (
    <div id={id} className="num space-y-2 border-t border-line bg-space-950/60 px-3 py-2.5 text-[11px]">
      <p className="break-all text-ink-dim">
        {entry.method} {entry.url}
      </p>
      {entry.statusText !== "" && entry.status !== null && (
        <p className="text-ink-faint">
          Status: <span className="text-ink-dim">{entry.status} {entry.statusText}</span>
        </p>
      )}
      {entry.errorMessage !== null && <p className="break-words text-err">{entry.errorMessage}</p>}
      {entry.requestBody !== null && entry.requestBody !== "" && (
        <DetailBlock title="Request body">{prettyBody(entry.requestBody)}</DetailBlock>
      )}
      {headers.length > 0 && (
        <div>
          <p className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            Response headers
          </p>
          {headers.map(([name, value]) => (
            <p key={name} className="break-all text-ink-faint">
              {name}: <span className="text-ink-dim">{value}</span>
            </p>
          ))}
        </div>
      )}
      {entry.state === "done" && (
        <DetailBlock title="Response body">
          {entry.responseBody === null ? "(empty body)" : prettyBody(entry.responseBody)}
        </DetailBlock>
      )}
    </div>
  );
}

function DetailBlock({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <p className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-ink-faint">{title}</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md bg-space-900 p-2 text-ink-dim">
        {children}
      </pre>
    </div>
  );
}

function EntryRow({ entry }: { entry: RequestLogEntry }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const path = shortPath(entry);
  const muted = entry.state === "aborted";

  return (
    <li className={`border-b border-line last:border-b-0 ${muted ? "opacity-55" : ""}`}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? detailsId : undefined}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-white/[0.03]"
      >
        <span className={`num w-12 shrink-0 text-[11px] font-semibold ${METHOD_COLOR[entry.method] ?? "text-ink-dim"}`}>
          {entry.method}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`num block truncate text-[12px] text-ink ${muted ? "line-through decoration-ink-faint" : ""}`}
            title={entry.url}
          >
            {path}
          </span>
          <span className="block text-[10px] text-ink-faint">
            {API_LABEL[entry.api]} API · {formatPreciseTime(entry.startedAt)}
          </span>
        </span>
        <EntryStatus entry={entry} />
        {expanded ? (
          <ChevronUp size={14} className="shrink-0 text-ink-faint" aria-hidden />
        ) : (
          <ChevronDown size={14} className="shrink-0 text-ink-faint" aria-hidden />
        )}
      </button>
      {expanded && <EntryDetails entry={entry} id={detailsId} />}
    </li>
  );
}

export function RequestLogDock() {
  const [open, setOpen] = useState(readStoredOpen);
  const entries = useRequestLog((state) => state.entries);
  const clear = useRequestLog((state) => state.clear);
  // Ko je dnevnik odprt, stevec osvezujemo vsako sekundo; zaprt kaze le tanek merilnik.
  const now = useNow(open ? 1000 : 5000);
  const used = countRecentLiveRequests(entries, now);
  const level = budgetLevel(used);
  const latest = entries[0];
  const panelId = useId();

  const toggle = (value: boolean) => {
    setOpen(value);
    storeOpen(value);
  };

  if (!open) {
    return (
      <div className="fixed bottom-4 left-4 z-20">
        <button
          type="button"
          onClick={() => toggle(true)}
          aria-expanded={false}
          aria-label={
            latest === undefined
              ? "Show request log, no requests yet"
              : `Show request log, ${entries.length} requests. Latest: ${latest.method} ${shortPath(latest)} ${latest.status ?? (latest.statusText !== "" ? latest.statusText : "pending")}`
          }
          className="glass flex h-10 max-w-[calc(100vw-2rem)] cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left transition-colors hover:border-line-strong"
        >
          <ScrollText size={15} className="shrink-0 text-ink-dim" aria-hidden />
          {latest === undefined ? (
            <span className="text-[12px] text-ink-dim">No requests yet</span>
          ) : (
            <>
              <EntryStatus entry={latest} />
              <span className="num max-w-[180px] truncate text-[12px] text-ink-dim">
                <span className="text-ink">{latest.method}</span> {shortPath(latest)}
              </span>
            </>
          )}
          <span className="chip num shrink-0">{entries.length}</span>
          <span className="flex w-10 shrink-0 flex-col gap-0.5" title={`${used} / ${RATE_LIMIT_PER_MINUTE} in the last 60 s. ${BUDGET_TOOLTIP}`}>
            <BudgetMeter used={used} />
          </span>
        </button>
      </div>
    );
  }

  return (
    <section
      id={panelId}
      aria-label="Request log"
      className="glass fixed bottom-4 left-4 z-20 flex max-h-[50vh] w-[440px] max-w-[calc(100vw-2rem)] animate-slide-up flex-col overflow-hidden"
    >
      <header className="shrink-0 border-b border-line px-3 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <ScrollText size={15} className="text-ink-dim" aria-hidden />
          <h2 className="font-display text-[14px] font-semibold">Requests</h2>
          <span className="chip num">{entries.length}</span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={clear}
              disabled={entries.length === 0}
            >
              <Trash2 size={13} aria-hidden />
              Clear
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => toggle(false)}
              aria-expanded
              aria-controls={panelId}
              aria-label="Hide request log"
            >
              <ChevronDown size={15} aria-hidden />
            </button>
          </div>
        </div>

        <div className="mt-2.5">
          <p className="flex items-center gap-1.5 text-[11px] text-ink-dim" title={BUDGET_TOOLTIP}>
            <span>
              Requests in the last 60 s:{" "}
              <span className={`num font-semibold ${BUDGET_TEXT[level]}`} data-testid="request-budget">
                {used} / {RATE_LIMIT_PER_MINUTE}
              </span>
            </span>
            <Info size={12} className="text-ink-faint" aria-hidden />
            <span className="sr-only">{BUDGET_TOOLTIP}</span>
          </p>
          <BudgetMeter used={used} className="mt-1.5" />
        </div>
      </header>

      {entries.length === 0 ? (
        <p className="px-3 py-6 text-center text-[12px] text-ink-faint">
          No requests yet. Search the catalog or open a satellite to see calls here.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Recent API requests, newest first">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
