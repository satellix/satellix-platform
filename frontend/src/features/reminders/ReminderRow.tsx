/* Ena vrstica v "My reminders": satelit, lokacija, prelet, zamik, stanje in preklic. */
import { BellRing, CalendarClock, MapPin } from "lucide-react";
import type { Reminder } from "@/api/queries";
import { formatCoordinate, formatDate, formatDateTime, formatDuration, formatShortDate, formatTime } from "@/lib/format";
import { canCancel, cancellationText, STATUS_STYLE } from "./reminderStatus";

interface ReminderRowProps {
  reminder: Reminder;
  onSelectSatellite: (reminder: Reminder) => void;
  onCancel: (reminder: Reminder) => void;
  cancelling: boolean;
}

export function ReminderRow({ reminder, onSelectSatellite, onCancel, cancelling }: ReminderRowProps) {
  const status = STATUS_STYLE[reminder.status];
  const sameDay = formatDate(reminder.scheduledAt) === formatDate(reminder.passStartTime);
  const notifyAt = sameDay ? formatTime(reminder.scheduledAt) : formatDateTime(reminder.scheduledAt);

  return (
    <li className="animate-fade-in rounded-xl border border-line bg-white/[0.02] p-3">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          className="min-w-0 cursor-pointer truncate text-left text-[14px] font-semibold text-ink underline-offset-2 hover:text-accent hover:underline"
          onClick={() => onSelectSatellite(reminder)}
          title={`Show ${reminder.satelliteName} on the globe`}
        >
          {reminder.satelliteName}
        </button>
        <span className={`chip shrink-0 font-semibold uppercase tracking-wider ${status.className}`} title={status.description}>
          {reminder.status}
        </span>
      </div>

      <ul className="mt-2 space-y-1 text-[12px] text-ink-dim">
        <li className="flex items-center gap-1.5">
          <MapPin size={12} className="shrink-0 text-ink-faint" aria-hidden />
          <span className="num">
            {formatCoordinate(reminder.latitude, "latitude")}, {formatCoordinate(reminder.longitude, "longitude")}
          </span>
          <span className="text-ink-faint">· {reminder.altitudeMeters} m</span>
        </li>
        <li className="flex items-center gap-1.5">
          <CalendarClock size={12} className="shrink-0 text-ink-faint" aria-hidden />
          <span>
            {formatShortDate(reminder.passStartTime)} · <span className="num text-ink">{formatTime(reminder.passStartTime)}</span>
          </span>
          <span className="text-ink-faint">
            · {formatDuration(reminder.passStartTime, reminder.passEndTime)} · max {reminder.maxElevationDegrees}°
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          <BellRing size={12} className="shrink-0 text-ink-faint" aria-hidden />
          <span>
            {reminder.minutesBefore} {reminder.minutesBefore === 1 ? "minute" : "minutes"} before · notify at{" "}
            <span className="num text-ink">{notifyAt}</span>
          </span>
        </li>
      </ul>

      <ClosingLine reminder={reminder} />

      {canCancel(reminder) && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => onCancel(reminder)}
            disabled={cancelling}
            aria-label={`Cancel reminder for ${reminder.satelliteName} on ${formatShortDate(reminder.passStartTime)}`}
          >
            {cancelling ? "Cancelling…" : "Cancel"}
          </button>
        </div>
      )}
    </li>
  );
}

/** Kako se je opomnik koncal (samo v zgodovini); pri preklicu je razlog obvezno viden. */
function ClosingLine({ reminder }: { reminder: Reminder }) {
  const reason = cancellationText(reminder.cancellationReason);
  if (reminder.completedAt === null && reason === null) {
    return null;
  }
  const when = reminder.completedAt === null ? "" : formatDateTime(reminder.completedAt);
  const text =
    reminder.status === "CANCELLED"
      ? (reason ?? "Cancelled")
      : reminder.status === "SENT"
        ? "Sent"
        : reminder.status === "EXPIRED"
          ? "Expired"
          : reminder.status === "FAILED"
            ? "Delivery failed"
            : "Finished";
  return (
    <p className="mt-2 border-t border-line pt-2 text-[11px] text-ink-faint">
      <span className="text-ink-dim">{text}</span>
      {when !== "" && <> · {when}</>}
    </p>
  );
}
