/*
 * Znacka s statusno kodo HTTP. Uporablja se ob vsaki sekciji, ki prikazuje podatke iz API-ja,
 * tudi pri uspehu (200, 201, 204), ker so bile statusne kode pomemben del predmeta.
 */
import { reasonPhrase, type ResponseMeta, type ResponseSource } from "@/api/problem";
import { formatLatency } from "@/lib/format";

export type StatusTone = "ok" | "warn" | "err" | "none";

/** Barvni razred glede na razred statusne kode. */
export function statusTone(status: number | null): StatusTone {
  if (status === null) {
    return "none";
  }
  if (status >= 500) {
    return "err";
  }
  if (status >= 400) {
    return "warn";
  }
  if (status >= 200 && status < 300) {
    return "ok";
  }
  return "none";
}

const TONE_CLASSES: Record<StatusTone, string> = {
  ok: "border-ok/35 bg-ok/10 text-ok",
  warn: "border-warn/40 bg-warn/10 text-warn",
  err: "border-err/40 bg-err/10 text-err",
  none: "border-idle/35 bg-idle/10 text-idle",
};

const SOURCE_LABEL: Record<ResponseSource, string> = {
  live: "live",
  mock: "mock",
  proxy: "proxy",
};

interface StatusBadgeProps {
  /** null = odgovora ni bilo. */
  status: number | null;
  durationMs?: number | null;
  /** Vir odgovora; "mock" je vedno oznacen, da demo podatkov ni mogoce zamenjati za prave. */
  source?: ResponseSource | null;
  /** Skrije besedni opis (npr. "OK"), ko je prostora malo. */
  compact?: boolean;
  className?: string;
}

export function StatusBadge({ status, durationMs, source, compact = false, className = "" }: StatusBadgeProps) {
  const tone = statusTone(status);
  const phrase = reasonPhrase(status);
  const code = status === null ? "ERR" : String(status);

  return (
    <span
      className={`num inline-flex h-[22px] items-center gap-1.5 rounded-md border px-1.5 text-[11px] font-semibold leading-none ${TONE_CLASSES[tone]} ${className}`}
      title={`HTTP ${code} ${phrase}`}
    >
      <span>{code}</span>
      {!compact && phrase !== "" && <span className="font-sans font-medium">{phrase}</span>}
      {durationMs !== null && durationMs !== undefined && (
        <span className="font-normal opacity-70">{formatLatency(durationMs)}</span>
      )}
      {source !== null && source !== undefined && source !== "live" && (
        <span
          className={`rounded px-1 py-px font-sans text-[9px] font-bold uppercase tracking-wider ${
            source === "mock" ? "bg-mock/20 text-mock" : "bg-idle/20 text-idle"
          }`}
        >
          {SOURCE_LABEL[source]}
        </span>
      )}
    </span>
  );
}

/** Znacka neposredno iz podatkov o odgovoru. */
export function ResponseBadge({
  meta,
  compact,
  className,
}: {
  meta: ResponseMeta;
  compact?: boolean;
  className?: string;
}) {
  return (
    <StatusBadge
      status={meta.status}
      durationMs={meta.durationMs}
      source={meta.source}
      compact={compact}
      className={className}
    />
  );
}
