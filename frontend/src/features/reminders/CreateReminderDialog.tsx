/*
 * Dialog "Create reminder" za izbrani vidni prelet (docs/notification-service.md, poglavje 2.1).
 *
 * Podatke preleta (zacetek, konec, elevacija) in lokacijo posljemo NESPREMENJENE, kot jih je
 * vrnila prva storitev oziroma kot so bile poslane vanjo. Druga storitev opomnike primerja po
 * tocnih vrednostih (satelit, lokacija, zacetek), zato bi ze zaokrozena koordinata ustvarila
 * "drug" prelet in pravilo o podvojenem opomniku (409) ne bi delovalo.
 */
import { useRef, useState, type ReactNode } from "react";
import { BellRing, Mail, ShieldAlert } from "lucide-react";
import { useCreateReminder, type CreateReminderInput, type PassesRequest, type VisualPass } from "@/api/queries";
import { fieldErrorFor, type ApiError } from "@/api/problem";
import { DEMO_EMAIL } from "@/auth/auth";
import { Field, fieldFeedback } from "@/components/Field";
import { formatCoordinate, formatDate, formatDateTime, formatDuration, formatTime } from "@/lib/format";
import { scheduledTime, validateMinutesBefore } from "@/lib/validation";
import { useSettings } from "@/state/settings";
import { ProblemCard } from "@/features/status/ProblemCard";
import { toastSuccess } from "@/features/status/toasts";
import { Modal } from "./Modal";

const DEFAULT_MINUTES = "15";
const TITLE_ID = "create-reminder-title";

interface CreateReminderDialogProps {
  pass: VisualPass;
  /** Zahteva, s katero je bil seznam preletov pridobljen (ne trenutna polja lokacije). */
  request: PassesRequest;
  noradId: number;
  satelliteName: string;
  onClose: () => void;
}

export function CreateReminderDialog({ pass, request, noradId, satelliteName, onClose }: CreateReminderDialogProps) {
  const clientChecks = useSettings((state) => state.clientChecks);
  const mutation = useCreateReminder();
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  // Vrednost ob zadnji oddaji: napaka streznika za polje velja samo, dokler je vrednost ista.
  const [submittedMinutes, setSubmittedMinutes] = useState<string | null>(null);
  const minutesRef = useRef<HTMLInputElement>(null);

  const clientError = validateMinutesBefore(minutes, pass.startTime);
  const serverError = submittedMinutes === minutes ? fieldErrorFor(mutation.error, "minutesBefore") : null;
  const feedback = fieldFeedback(clientChecks, clientError, serverError);
  const preview = scheduledTime(minutes, pass.startTime);

  const submit = () => {
    const input: CreateReminderInput = {
      noradId,
      satelliteName,
      latitude: request.latitude,
      longitude: request.longitude,
      altitudeMeters: request.altitudeMeters,
      passStartTime: pass.startTime,
      passEndTime: pass.endTime,
      maxElevationDegrees: pass.maxElevationDegrees,
      minutesBefore: minutes,
    };
    setSubmittedMinutes(minutes);
    mutation.mutate(input, {
      onSuccess: (result) => {
        const location = result.meta.headers.location;
        // Cas obvestila vzamemo iz odgovora (scheduledAt), ker ga dokoncno izracuna streznik.
        const description =
          `You will be notified on ${formatDateTime(result.data.scheduledAt)}.` +
          (location !== undefined ? ` Location: ${location}` : "");
        toastSuccess("Reminder created", result.meta, description);
        onClose();
      },
    });
  };

  return (
    <Modal labelledBy={TITLE_ID} onClose={onClose} initialFocus={minutesRef}>
      <form
        noValidate
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (!feedback.blocks && !mutation.isPending) {
            submit();
          }
        }}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-5 py-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <BellRing size={16} aria-hidden />
          </span>
          <h2 id={TITLE_ID} className="font-display text-[17px] font-semibold tracking-tight">
            Create reminder
          </h2>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <PassSummary pass={pass} request={request} satelliteName={satelliteName} />

          <Field label="Remind me" htmlFor="reminder-minutes" feedback={feedback}>
            <div className="flex items-center gap-2">
              <input
                ref={minutesRef}
                id="reminder-minutes"
                className="input num w-20 text-center"
                inputMode="numeric"
                autoComplete="off"
                value={minutes}
                data-state={feedback.state}
                aria-invalid={feedback.state === "error" ? true : undefined}
                aria-describedby={feedback.message !== null ? "reminder-minutes-message" : "reminder-minutes-unit"}
                onChange={(event) => setMinutes(event.target.value)}
              />
              <span id="reminder-minutes-unit" className="text-[13px] text-ink-dim">
                minutes before the pass
              </span>
            </div>
          </Field>

          <p className="rounded-lg border border-accent/25 bg-accent/[0.06] px-3 py-2 text-[13px] text-ink" aria-live="polite">
            {preview === null ? (
              "Enter a number of minutes to see when you will be notified."
            ) : (
              <>
                You will be notified at <span className="num font-semibold">{formatTime(preview)}</span>
                {formatDate(preview) !== formatDate(pass.startTime) && <> on {formatDate(preview)}</>}.
              </>
            )}
          </p>

          <SendTo />

          {mutation.error !== null && (
            <ProblemCard error={mutation.error} heading={headingFor(mutation.error)} />
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          {!clientChecks && (
            <span className="chip mr-auto border-warn/40 text-warn" title="Client-side checks are off">
              <ShieldAlert size={11} aria-hidden />
              Checks off
            </span>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={feedback.blocks || mutation.isPending}>
            {mutation.isPending ? "Creating…" : "Create reminder"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PassSummary({ pass, request, satelliteName }: { pass: VisualPass; request: PassesRequest; satelliteName: string }) {
  const latitude = Number(request.latitude);
  const longitude = Number(request.longitude);
  const location =
    Number.isFinite(latitude) && Number.isFinite(longitude)
      ? `${formatCoordinate(latitude, "latitude")}, ${formatCoordinate(longitude, "longitude")} · ${request.altitudeMeters} m`
      : `${request.latitude}, ${request.longitude}`;
  const rows: [string, string][] = [
    ["Satellite", satelliteName],
    ["Location", location],
    ["Date", formatDate(pass.startTime)],
    ["Pass starts", formatTime(pass.startTime)],
    ["Duration", formatDuration(pass.startTime, pass.endTime)],
    ["Max elevation", `${pass.maxElevationDegrees}°`],
  ];
  return (
    <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 rounded-xl border border-line bg-space-950/40 p-3 text-[13px]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-faint">{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value}</dd>
        </div>
      ))}
      <p className="col-span-2 mt-1 text-[11px] text-ink-faint">Times are in your local time.</p>
    </dl>
  );
}

/** Komu bo opomnik poslan. Naslov pride iz prijavljenega racuna, zato ga ni mogoce urejati. */
function SendTo() {
  const source = useSettings((state) => state.notificationSource);
  const identity = useSettings((state) => state.demoIdentity);

  let content: ReactNode;
  if (source === "demo" && identity !== "signed-out") {
    content = (
      <>
        <span className="num text-ink">{DEMO_EMAIL}</span>
        {identity === "unverified" && <span className="ml-1.5 text-warn">(not verified)</span>}
      </>
    );
  } else if (source === "demo") {
    content = <span className="text-ink-dim">You are signed out, so the service will reject this request.</span>;
  } else {
    content = (
      <span className="text-ink-dim">
        The email of your signed-in account. Sign-in is not connected yet, so the live service will reject this
        request.
      </span>
    );
  }
  return (
    <div className="flex items-start gap-2 text-[13px]">
      <Mail size={14} className="mt-0.5 shrink-0 text-ink-faint" aria-hidden />
      <p>
        <span className="text-ink-faint">Send to </span>
        {content}
      </p>
    </div>
  );
}

function headingFor(error: ApiError): string {
  switch (error.status) {
    case 401:
      return "Sign in to create reminders";
    case 403:
      return "Verify your email address first";
    case 409:
      return "Reminder not created: it conflicts with your reminders";
    case 422:
      return "Reminder not created: check the values";
    case 501:
      return "Reminders are not available yet";
    default:
      return "Could not create the reminder";
  }
}
