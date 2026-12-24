/*
 * Seznam vidnih preletov v lokalnem casu uporabnika z gumbom "Remind me" v vsaki vrstici.
 * API vraca case v UTC; pretvorbo v lokalni cas naredi format.ts (Intl).
 */
import { BellPlus } from "lucide-react";
import type { VisualPass } from "@/api/queries";
import { formatDuration, formatShortDate, formatTime } from "@/lib/format";

interface PassesTableProps {
  passes: VisualPass[];
  satelliteName: string;
  /** null, ce opomnika ni mogoce ustvariti (npr. NORAD ID ni stevilo). */
  onRemind: ((pass: VisualPass) => void) | null;
}

export function PassesTable({ passes, satelliteName, onRemind }: PassesTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-[12px]">
        <caption className="sr-only">Visible passes of {satelliteName}, in your local time</caption>
        <thead className="bg-white/[0.03] text-[10px] uppercase tracking-wider text-ink-faint">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">
              Pass
            </th>
            <th scope="col" className="whitespace-nowrap px-2 py-2 font-semibold">
              <abbr title="Maximum elevation above the horizon" className="no-underline">
                Max elev.
              </abbr>
            </th>
            <th scope="col" className="px-3 py-2">
              <span className="sr-only">Reminder</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {passes.map((pass) => (
            <tr key={pass.startTime} className="border-t border-line transition-colors hover:bg-white/[0.03]">
              <td className="whitespace-nowrap px-3 py-2">
                <span className="block text-ink">{formatShortDate(pass.startTime)}</span>
                <span className="num text-ink-dim">
                  {formatTime(pass.startTime)}–{formatTime(pass.endTime)}
                </span>
                <span className="text-[11px] text-ink-faint"> · {formatDuration(pass.startTime, pass.endTime)}</span>
              </td>
              <td className="px-2 py-2">
                <ElevationCue degrees={pass.maxElevationDegrees} />
              </td>
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={onRemind === null}
                  onClick={() => onRemind?.(pass)}
                  aria-label={`Remind me about the pass on ${formatShortDate(pass.startTime)} at ${formatTime(pass.startTime)}`}
                >
                  <BellPlus size={13} aria-hidden />
                  Remind me
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Visji prelet je lazje videti (dlje od obzorja, manj ozracja in ovir). */
function elevationLevel(degrees: number): { label: string; color: string } {
  if (degrees >= 60) {
    return { label: "High pass, easy to spot", color: "var(--color-ok)" };
  }
  if (degrees >= 30) {
    return { label: "Medium height", color: "var(--color-accent)" };
  }
  return { label: "Low, close to the horizon", color: "var(--color-ink-faint)" };
}

/**
 * Majhen "nebesni svod": polkrog nad obzorjem in pika na najvisji tocki preleta.
 * Pika je pod kotom elevacije, zato je visina preleta razvidna brez branja stevilke.
 */
export function ElevationCue({ degrees }: { degrees: number }) {
  const level = elevationLevel(degrees);
  const clamped = Math.max(0, Math.min(90, degrees));
  const angle = (clamped * Math.PI) / 180;
  const radius = 11;
  const cx = 14;
  const cy = 14;
  const x = cx - radius * Math.cos(angle);
  const y = cy - radius * Math.sin(angle);

  return (
    <span className="inline-flex items-center gap-1.5" title={level.label}>
      <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden>
        <line x1="1" y1={cy} x2="27" y2={cy} stroke="var(--color-line-strong)" strokeWidth="1" />
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`} fill="none" stroke="var(--color-line-strong)" strokeDasharray="2 2" />
        <line x1={cx} y1={cy} x2={x} y2={y} stroke={level.color} strokeWidth="1.25" />
        <circle cx={x} cy={y} r="2.4" fill={level.color} />
      </svg>
      <span className="num text-ink">{degrees.toFixed(1)}°</span>
      <span className="sr-only">({level.label})</span>
    </span>
  );
}
