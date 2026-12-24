/*
 * Demo controls: gumb v zgornji vrstici in pojavno okno z nastavitvami za predstavitev.
 *
 * Tukaj uporabnik izbere vir podatkov (prava storitev ali vgrajeni mock), vklopi ali izklopi
 * preverjanje na odjemalcu, izsili statusno kodo naslednjega demo odgovora in izbere demo
 * identiteto. Vse to obstaja zato, da lahko na predstavitvi pokazemo vsako statusno kodo.
 */
import { useEffect, useId, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { reasonPhrase } from "@/api/problem";
import { Segmented, Switch } from "@/components/controls";
import { setDataSource } from "@/mocks/control";
import {
  anyDemoSource,
  FORCEABLE_STATUSES,
  useSettings,
  type DataSource,
  type DemoIdentity,
  type ForceableStatus,
} from "@/state/settings";

const SOURCE_OPTIONS = [
  { value: "live", label: "Live" },
  { value: "demo", label: "Demo" },
] as const satisfies readonly { value: DataSource; label: string }[];

const SOURCE_HELP: Record<DataSource, string> = {
  live: "Calls the real service through the dev proxy (localhost:8080 / 8081).",
  demo: "Built-in mock, no backend needed.",
};

const IDENTITY_OPTIONS = [
  { value: "signed-out", label: "Signed out" },
  { value: "unverified", label: "Unverified email" },
  { value: "verified", label: "Verified" },
] as const satisfies readonly { value: DemoIdentity; label: string }[];

const IDENTITY_HINT: Record<DemoIdentity, string> = {
  "signed-out": "Reminder calls answer 401 Unauthorized. With client-side checks on, the app asks you to sign in instead of sending them.",
  unverified: "Creating a reminder answers 403 Forbidden (blocked while client-side checks are on). Listing still works.",
  verified: "Reminder calls succeed.",
};

/** Ali je kaj nastavljeno drugace od obicajnega; takrat gumb dobi oznako. */
function describeActive(forcedStatus: ForceableStatus | null, clientChecks: boolean): string[] {
  const active: string[] = [];
  if (forcedStatus !== null) {
    active.push(`Next demo response forced to ${forcedStatus}`);
  }
  if (!clientChecks) {
    active.push("Client-side checks are off");
  }
  return active;
}

export function DemoControls() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();

  const forcedStatus = useSettings((state) => state.forcedStatus);
  const clientChecks = useSettings((state) => state.clientChecks);
  const active = describeActive(forcedStatus, clientChecks);

  // Fokus premaknemo v okno, da lahko uporabnik tipkovnice takoj nadaljuje v njem.
  useEffect(() => {
    if (open) {
      dialogRef.current?.focus();
    }
  }, [open]);

  // Okno zapremo s tipko Escape ali s klikom izven njega, kot pri obicajnem pojavnem meniju.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // preventDefault oznaci tipko kot porabljeno: stranska plosca satelita zato ostane odprta
        // (njen poslusalec preveri defaultPrevented) in Escape zapre samo to okno.
        event.preventDefault();
        setOpen(false);
        // Fokus vrnemo na gumb, sicer bi se izgubil na zacetek strani.
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={`btn relative bg-space-800/80 ${open ? "border-line-strong bg-space-700" : ""}`}
        aria-label="Demo controls"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        title={active.length > 0 ? active.join(". ") : "Demo controls"}
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontal size={15} aria-hidden />
        <span className="hidden lg:inline">Demo controls</span>
        {active.length > 0 && (
          <span
            data-testid="demo-controls-indicator"
            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-space-900 bg-warn"
            aria-hidden
          />
        )}
      </button>

      {open && (
        <div
          ref={dialogRef}
          id={dialogId}
          role="dialog"
          aria-label="Demo controls"
          tabIndex={-1}
          className="glass absolute right-0 top-full z-40 mt-2 w-[340px] max-w-[calc(100vw-2rem)] animate-slide-up p-4 outline-none"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold">Demo controls</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon -mr-1.5"
              aria-label="Close demo controls"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <X size={15} aria-hidden />
            </button>
          </div>

          <div className="space-y-4 text-[12px]">
            <DataSourceSection />
            <Divider />
            <ClientChecksSection />
            <Divider />
            <ForceStatusSection />
            <Divider />
            <IdentitySection />
          </div>
        </div>
      )}
    </div>
  );
}

function Divider() {
  return <hr className="border-line" />;
}

function DataSourceSection() {
  const satelliteSource = useSettings((state) => state.satelliteSource);
  const notificationSource = useSettings((state) => state.notificationSource);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const change = (api: "satellite" | "notification", source: DataSource) => {
    setSwitchError(null);
    // Preklop na demo najprej zazene mock (service worker); ce to ne uspe, uporabniku povemo.
    setDataSource(api, source).catch(() => {
      setSwitchError("The built-in mock could not start. Reload the page and try again.");
    });
  };

  return (
    <section aria-labelledby="demo-source-title">
      <h3 id="demo-source-title" className="section-title mb-2">
        Data source
      </h3>
      <div className="space-y-3">
        <SourceRow
          label="Satellite API"
          value={satelliteSource}
          onChange={(source) => change("satellite", source)}
        />
        <SourceRow
          label="Reminder API"
          value={notificationSource}
          onChange={(source) => change("notification", source)}
        />
      </div>
      {switchError !== null && (
        <p role="alert" className="mt-2 text-err">
          {switchError}
        </p>
      )}
    </section>
  );
}

function SourceRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: DataSource;
  onChange: (source: DataSource) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-ink">{label}</span>
        <Segmented label={label} value={value} onChange={onChange} options={SOURCE_OPTIONS} size="sm" />
      </div>
      <p className="mt-1 text-[11px] text-ink-faint">{SOURCE_HELP[value]}</p>
    </div>
  );
}

function ClientChecksSection() {
  const clientChecks = useSettings((state) => state.clientChecks);
  const setClientChecks = useSettings((state) => state.setClientChecks);

  return (
    <section className="flex items-start justify-between gap-3">
      <div>
        <h3 className="section-title">Client-side checks</h3>
        <p className="mt-1 text-[11px] text-ink-faint">
          {clientChecks
            ? "On: invalid values are stopped in the browser with a message."
            : "Off: invalid values are sent as-is so the server's 400/422 is shown."}
        </p>
      </div>
      <Switch label="Client-side checks" checked={clientChecks} onChange={setClientChecks} />
    </section>
  );
}

function ForceStatusSection() {
  const forcedStatus = useSettings((state) => state.forcedStatus);
  const setForcedStatus = useSettings((state) => state.setForcedStatus);
  const satelliteSource = useSettings((state) => state.satelliteSource);
  const notificationSource = useSettings((state) => state.notificationSource);
  // Pravi storitvi ne moremo narociti, kaj naj vrne, zato to deluje samo z mockom.
  const enabled = anyDemoSource({ satelliteSource, notificationSource });

  return (
    <section aria-labelledby="demo-force-title">
      <h3 id="demo-force-title" className="section-title">
        Force next response
      </h3>
      <p className="mt-1 text-[11px] text-ink-faint">
        {enabled
          ? "Applies once, to the next demo request."
          : "Switch an API to Demo to use this. The real services decide their own responses."}
      </p>
      {/* fieldset disabled onemogoci vse gumbe naenkrat in to sporoci tudi bralniku zaslona. */}
      <fieldset disabled={!enabled} className="mt-2 grid grid-cols-4 gap-1.5 disabled:opacity-45">
        <legend className="sr-only">Status code for the next demo response</legend>
        {FORCEABLE_STATUSES.map((status) => {
          const armed = forcedStatus === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={armed}
              title={`${status} ${reasonPhrase(status)}`}
              onClick={() => setForcedStatus(armed ? null : status)}
              className={`num flex h-8 cursor-pointer items-center justify-center rounded-lg border text-[12px] font-semibold transition-colors disabled:cursor-not-allowed ${
                armed
                  ? status >= 500
                    ? "border-err/60 bg-err/15 text-err"
                    : "border-warn/60 bg-warn/15 text-warn"
                  : "border-line bg-space-950/50 text-ink-dim hover:border-line-strong hover:text-ink"
              }`}
            >
              {status}
            </button>
          );
        })}
      </fieldset>
      {forcedStatus !== null && enabled && (
        <p role="status" className="mt-2 flex items-center justify-between gap-2 text-warn">
          <span>
            Armed: next demo request gets{" "}
            <span className="font-semibold">
              <span className="num">{forcedStatus}</span> {reasonPhrase(forcedStatus)}
            </span>
            .
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForcedStatus(null)}>
            Disarm
          </button>
        </p>
      )}
    </section>
  );
}

function IdentitySection() {
  const demoIdentity = useSettings((state) => state.demoIdentity);
  const setDemoIdentity = useSettings((state) => state.setDemoIdentity);
  const notificationSource = useSettings((state) => state.notificationSource);
  const enabled = notificationSource === "demo";

  return (
    <section aria-labelledby="demo-identity-title">
      <h3 id="demo-identity-title" className="section-title">
        Demo identity
      </h3>
      <fieldset disabled={!enabled} className="mt-2 disabled:opacity-45">
        <legend className="sr-only">Who the reminder API thinks you are</legend>
        <Segmented
          label="Demo identity"
          value={demoIdentity}
          onChange={setDemoIdentity}
          options={IDENTITY_OPTIONS}
          size="sm"
        />
      </fieldset>
      <p className="mt-1.5 text-[11px] text-ink-faint">
        {enabled
          ? IDENTITY_HINT[demoIdentity]
          : "Applies only when the Reminder API is in Demo. In Live, your Keycloak account is used (Sign in, top right)."}
      </p>
    </section>
  );
}
