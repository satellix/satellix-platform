/*
 * Prikaz napake API-ja: statusna koda, naslov, podrobnosti, napake po poljih, odstevanje
 * Retry-After in surov odgovor. Uporabljajo jo vse sekcije, da so napake povsod videti enako.
 */
import type { ReactNode } from "react";
import { RotateCw } from "lucide-react";
import type { ApiError } from "@/api/problem";
import { StatusBadge, statusTone, type StatusTone } from "./StatusBadge";
import { useCountdown } from "./useCountdown";

const BORDER: Record<StatusTone, string> = {
  ok: "border-ok/30",
  warn: "border-warn/30 bg-warn/[0.04]",
  err: "border-err/30 bg-err/[0.04]",
  none: "border-idle/30 bg-idle/[0.04]",
};

/**
 * Kratka razlaga v jeziku uporabnika: kaj se je zgodilo in kaj lahko naredi.
 * Sporocilo streznika (detail) prikazemo posebej in ga ne spreminjamo.
 */
export function explainError(error: ApiError): string | null {
  if (error.kind === "proxy") {
    return "The service is not running or not reachable. Start it, or switch this API to Demo in Demo controls.";
  }
  if (error.kind === "network") {
    return "Check your connection and that the dev server is running, then try again.";
  }
  switch (error.status) {
    case 401:
      return "This call needs a signed-in user: the request had no access token the service accepts.";
    case 403:
      return "Your account cannot do this. Creating a reminder needs a verified email address.";
    case 404:
      return error.meta.api === "satellite"
        ? "This satellite is not in the active catalog."
        : "This reminder no longer exists.";
    case 429:
      return "Too many requests. The satellite API allows 20 per minute.";
    case 501:
      return "The service has not implemented this operation yet.";
    case 502:
      return "The upstream data provider (N2YO) returned an unusable response.";
    case 503:
      return error.meta.api === "satellite"
        ? "The catalog has not been imported yet, or the upstream provider is unavailable or has no API key."
        : "The notification service is temporarily unavailable.";
    default:
      return null;
  }
}

function prettyBody(bodyText: string | null): string {
  if (bodyText === null) {
    return "(empty body)";
  }
  try {
    return JSON.stringify(JSON.parse(bodyText), null, 2);
  } catch {
    return bodyText;
  }
}

interface ProblemCardProps {
  error: ApiError;
  /** Kaj je uporabnik poskusal, npr. "Could not load visible passes". */
  heading?: string;
  onRetry?: () => void;
  retrying?: boolean;
  /** Dodatna dejanja pod razlago, npr. gumb za prijavo ob 401 (features/account/AuthPrompts). */
  actions?: ReactNode;
  className?: string;
}

export function ProblemCard({ error, heading, onRetry, retrying = false, actions, className = "" }: ProblemCardProps) {
  const tone = statusTone(error.status);
  const secondsLeft = useCountdown(error.retryAt);
  const explanation = explainError(error);
  const headerEntries = Object.entries(error.meta.headers);

  return (
    <div role="alert" className={`animate-fade-in rounded-xl border p-3 ${BORDER[tone]} ${className}`}>
      {heading !== undefined && <p className="mb-2 text-[13px] font-semibold text-ink">{heading}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={error.status} durationMs={error.meta.durationMs} source={error.meta.source} />
        {error.kind === "http" && (
          <span className="chip" title="The response had no Problem Details body">
            no problem body
          </span>
        )}
      </div>

      {error.detail !== null && (
        <p className="mt-2 break-words text-[13px] text-ink">
          {/* Odgovor razvojnega posrednika ni odgovor storitve, zato ga tudi ne pripisemo njej. */}
          <span className="text-ink-faint">{error.kind === "proxy" ? "Dev proxy says: " : "Server says: "}</span>
          {error.detail}
        </p>
      )}
      {explanation !== null && <p className="mt-1.5 text-[12px] text-ink-dim">{explanation}</p>}
      {actions}

      {error.fieldErrors.length > 0 && (
        <ul className="mt-2 space-y-1">
          {error.fieldErrors.map((item, index) => (
            <li key={`${item.pointer}-${index}`} className="flex gap-2 text-[12px]">
              <code className="num shrink-0 rounded bg-space-700 px-1.5 py-0.5 text-warn">{item.pointer}</code>
              <span className="text-ink-dim">{item.detail}</span>
            </li>
          ))}
        </ul>
      )}

      {(onRetry !== undefined || secondsLeft > 0) && (
        <div className="mt-3 flex items-center gap-3">
          {onRetry !== undefined && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onRetry}
              disabled={retrying || secondsLeft > 0}
            >
              <RotateCw size={13} className={retrying ? "animate-spin" : ""} aria-hidden />
              {secondsLeft > 0 ? `Retry in ${secondsLeft} s` : "Try again"}
            </button>
          )}
          {secondsLeft > 0 && (
            <span className="num text-[11px] text-ink-faint">Retry-After: {error.retryAfterSeconds} s</span>
          )}
        </div>
      )}

      <details className="mt-2 text-[11px] text-ink-faint">
        <summary className="cursor-pointer select-none hover:text-ink-dim">Response details</summary>
        <div className="num mt-1.5 space-y-1 rounded-lg bg-space-950/70 p-2">
          <p className="break-all text-ink-dim">
            {error.meta.method} {error.meta.url}
          </p>
          {headerEntries.map(([name, value]) => (
            <p key={name} className="break-all">
              {name}: <span className="text-ink-dim">{value}</span>
            </p>
          ))}
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all text-ink-dim">
            {prettyBody(error.meta.bodyText)}
          </pre>
        </div>
      </details>
    </div>
  );
}
