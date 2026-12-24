/*
 * Vidni preleti iz GET /satellites/{noradId}/visual-passes in vstop v ustvarjanje opomnika.
 *
 * Zahtevek se poslje SAMO ob pritisku na "Find visible passes": prva storitev dovoli 20 klicev
 * na minuto, vsak klic pa porabi tudi kvoto pri N2YO. Ce bi klicali ob vsakem tipkanju
 * koordinat, bi kvoto porabili v nekaj sekundah.
 */
import { useState } from "react";
import { Eye, Search, ShieldCheck, Telescope } from "lucide-react";
import { useVisualPasses, type PassesRequest, type VisualPass } from "@/api/queries";
import { Field, fieldFeedback, type FieldFeedback } from "@/components/Field";
import { Switch } from "@/components/controls";
import { formatCoordinate } from "@/lib/format";
import { LIMITS } from "@/lib/validation";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { ProblemCard } from "@/features/status/ProblemCard";
import { PanelSection } from "@/features/satellite/PanelSection";
import { QueryBadge } from "@/features/satellite/QueryBadge";
import { CreateReminderDialog } from "@/features/reminders/CreateReminderDialog";
import { LocationPicker, type LocationField } from "./LocationPicker";
import { PassesTable } from "./PassesTable";
import { clientErrors, DEFAULT_DAYS, PASS_FIELDS, sameRequest, serverErrorFor, type PassField } from "./passesForm";

/** Kar sekcija potrebuje o satelitu; ime in ID prideta iz podrobnosti, ko so nalozene. */
export interface PassesSatellite {
  /** null, ce NORAD ID v URL-ju ni stevilo; takrat opomnika ni mogoce ustvariti. */
  noradId: number | null;
  name: string;
  /**
   * false, ce je ime le nadomestek ("NORAD 25544"), ker podrobnosti niso prisle. Opomnik
   * shrani ime satelita, zato ga brez pravega imena ne ustvarimo.
   */
  nameKnown: boolean;
}

interface PassesSectionProps {
  satellite: PassesSatellite;
}

export function PassesSection({ satellite }: PassesSectionProps) {
  const selectedNoradId = useUi((state) => state.selectedNoradId);
  const observer = useUi((state) => state.observer);
  const clientChecks = useSettings((state) => state.clientChecks);
  // Odprt dialog "Create reminder" je v skupni shrambi, da prezivi preusmeritev na prijavo.
  const reminderDraft = useUi((state) => state.reminderDraft);
  const setReminderDraft = useUi((state) => state.setReminderDraft);
  const draft = reminderDraft !== null && reminderDraft.noradId === satellite.noradId ? reminderDraft : null;
  // Po vrnitvi s prijave osnutek ze obstaja: z njegovo zahtevo znova nalozimo isti seznam
  // preletov, da je za dialogom to, kar je uporabnik gledal pred odhodom.
  const [days, setDays] = useState(() => draft?.request.days ?? DEFAULT_DAYS);
  // Zahteva, ki je bila nazadnje poslana. Seznam in opomniki vedno uporabljajo njo, ne trenutnih polj.
  const [request, setRequest] = useState<PassesRequest | null>(() => draft?.request ?? null);

  const query = useVisualPasses(selectedNoradId, request);

  const values: PassesRequest = {
    latitude: observer.latitude,
    longitude: observer.longitude,
    altitudeMeters: observer.altitudeMeters,
    days,
  };
  const errors = clientErrors(values);
  const feedback = Object.fromEntries(
    PASS_FIELDS.map((field) => [
      field,
      fieldFeedback(clientChecks, errors[field], serverErrorFor(query.error, request, values, field)),
    ]),
  ) as Record<PassField, FieldFeedback>;
  const blocked = PASS_FIELDS.some((field) => feedback[field].blocks);

  const submit = () => {
    // Enaka zahteva kot prej ne spremeni kljuca poizvedbe, zato jo ponovimo izrecno.
    if (request !== null && sameRequest(request, values)) {
      void query.refetch();
    } else {
      setRequest(values);
    }
  };

  const locationFeedback: Record<LocationField, FieldFeedback> = {
    latitude: feedback.latitude,
    longitude: feedback.longitude,
    altitudeMeters: feedback.altitudeMeters,
  };
  const outdated = request !== null && !sameRequest(request, values);

  const openReminder = (pass: VisualPass) => {
    if (request !== null && satellite.noradId !== null) {
      setReminderDraft({ noradId: satellite.noradId, satelliteName: satellite.name, request, pass });
    }
  };

  return (
    <PanelSection
      id="sat-passes"
      title="Visible passes"
      icon={Eye}
      badge={
        request === null ? undefined : (
          <QueryBadge data={query.data} error={query.error} isFetching={query.isFetching} />
        )
      }
    >
      <p className="mb-3 text-[12px] text-ink-dim">
        Find when {satellite.name} can be seen with the naked eye from your location.
      </p>

      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!blocked) {
            submit();
          }
        }}
      >
        <LocationPicker feedback={locationFeedback} />

        {/* Gumb je v isti vrstici kot polje, sporocilo pa pod obema: dolga napaka streznika se tako
            ne lomi v ozek stolpec in gumb ostane poravnan s poljem. */}
        <Field label="Days ahead" htmlFor="passes-days" feedback={feedback.days} hint={`${LIMITS.days.min} to ${LIMITS.days.max}`}>
          <div className="flex items-center gap-2">
            <input
              id="passes-days"
              className="input num w-[92px] shrink-0 text-[12px]"
              inputMode="numeric"
              autoComplete="off"
              value={days}
              data-state={feedback.days.state}
              aria-invalid={feedback.days.state === "error" ? true : undefined}
              aria-describedby={feedback.days.message !== null ? "passes-days-message" : undefined}
              onChange={(event) => setDays(event.target.value)}
            />
            <button type="submit" className="btn btn-primary flex-1" disabled={blocked || query.isFetching}>
              <Search size={14} aria-hidden />
              Find visible passes
            </button>
          </div>
        </Field>

        <ClientChecksToggle />
      </form>

      <p className="sr-only" role="status">
        {announcement(request, query)}
      </p>
      <div className="mt-4">
        {outdated && query.data !== undefined && query.error === null && <OutdatedNotice request={request} />}
        <PassesResults
          request={request}
          query={query}
          satellite={satellite}
          onRemind={satellite.noradId === null || !satellite.nameKnown ? null : openReminder}
        />
      </div>

      {draft !== null && (
        <CreateReminderDialog
          pass={draft.pass}
          request={draft.request}
          noradId={draft.noradId}
          satelliteName={draft.satelliteName}
          onClose={() => setReminderDraft(null)}
        />
      )}
    </PanelSection>
  );
}

/**
 * Stikalo za preverjanje na odjemalcu kar ob obrazcu: ob demonstraciji je tako takoj jasno,
 * zakaj je gumb onemogocen ali zakaj je zahtevek odsel z neveljavno vrednostjo.
 */
function ClientChecksToggle() {
  const clientChecks = useSettings((state) => state.clientChecks);
  const setClientChecks = useSettings((state) => state.setClientChecks);
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-white/[0.02] px-2.5 py-2">
      <ShieldCheck size={14} className={clientChecks ? "text-ok" : "text-warn"} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-ink">Check inputs before sending</p>
        <p className="text-[11px] text-ink-faint">
          {clientChecks ? "Invalid values are blocked here." : "Off: invalid values go to the server, which answers 400."}
        </p>
      </div>
      <Switch checked={clientChecks} onChange={setClientChecks} label="Check inputs before sending" />
    </div>
  );
}

function OutdatedNotice({ request }: { request: PassesRequest }) {
  const latitude = Number(request.latitude);
  const longitude = Number(request.longitude);
  const where =
    Number.isFinite(latitude) && Number.isFinite(longitude)
      ? `${formatCoordinate(latitude, "latitude")}, ${formatCoordinate(longitude, "longitude")}`
      : `${request.latitude}, ${request.longitude}`;
  return (
    <p className="mb-2 rounded-lg border border-warn/30 bg-warn/[0.06] px-2.5 py-2 text-[12px] text-ink-dim">
      These passes are for <span className="num text-ink">{where}</span> over {request.days} days. Press{" "}
      <span className="text-ink">Find visible passes</span> to update them for the new values.
    </p>
  );
}

interface PassesResultsProps {
  request: PassesRequest | null;
  query: ReturnType<typeof useVisualPasses>;
  satellite: PassesSatellite;
  onRemind: ((pass: VisualPass) => void) | null;
}

function PassesResults({ request, query, satellite, onRemind }: PassesResultsProps) {
  if (request === null) {
    return null;
  }
  // Napaka pred podatki: neuspesen ponovni klic obdrzi stare podatke, a pokazati moramo kodo.
  if (query.error !== null) {
    return (
      <ProblemCard
        error={query.error}
        heading="Could not load visible passes"
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  if (query.data === undefined) {
    return <PassesSkeleton />;
  }

  const passes = query.data.data.passes;
  if (passes.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-4 py-5 text-center">
        <Telescope size={22} className="text-ink-faint" aria-hidden />
        <p className="mt-2 text-[13px] font-medium text-ink">No visible passes in the next {request.days} days</p>
        <p className="mt-1 text-[12px] text-ink-dim">
          A pass is visible when the satellite is sunlit while your sky is dark. Geostationary and other high
          satellites never pass overhead. Try more days or another location.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] text-ink">
          <span className="num font-semibold">{passes.length}</span> visible {passes.length === 1 ? "pass" : "passes"} in
          the next {request.days} days
        </p>
        <p className="text-[11px] text-ink-faint" title="Times are converted from UTC to your device's time zone.">
          Local time · {localTimeZone()}
        </p>
      </div>
      <PassesTable passes={passes} satelliteName={satellite.name} onRemind={onRemind} />
      {onRemind === null && (
        <p className="text-[11px] text-ink-faint">Reminders need the satellite&apos;s catalog details, which did not load.</p>
      )}
    </div>
  );
}

/** Kratko besedilo za bralnik zaslona; celotne tabele ne beremo ob vsaki spremembi. */
function announcement(request: PassesRequest | null, query: ReturnType<typeof useVisualPasses>): string {
  if (request === null || query.error !== null) {
    return "";
  }
  if (query.isFetching) {
    return "Searching for visible passes…";
  }
  const count = query.data?.data.passes.length;
  if (count === undefined) {
    return "";
  }
  return count === 0 ? "No visible passes found." : `${count} visible ${count === 1 ? "pass" : "passes"} found.`;
}

function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function PassesSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading visible passes">
      <div className="skeleton h-3 w-44" />
      {[0, 1, 2].map((index) => (
        <div key={index} className="skeleton h-10 w-full" />
      ))}
    </div>
  );
}
