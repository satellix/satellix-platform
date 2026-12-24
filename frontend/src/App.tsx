/*
 * Ogrodje aplikacije: globus cez cel zaslon, nad njim pa plavajoci deli vmesnika.
 * Vsak del je svoja komponenta v src/features; tukaj je samo razporeditev.
 */
import { lazy, Suspense, useEffect } from "react";
import { FlaskConical, MapPin, Orbit } from "lucide-react";
import { AccountButton } from "@/features/account/AccountButton";
import { SearchBar } from "@/features/search/SearchBar";
import { SidePanel } from "@/features/satellite/SidePanel";
import { MyReminders } from "@/features/reminders/MyReminders";
import { RemindersButton } from "@/features/reminders/RemindersButton";
import { DemoControls } from "@/features/settings/DemoControls";
import { RequestLogDock } from "@/features/status/RequestLogDock";
import { RateLimitBanner } from "@/features/status/RateLimitBanner";
import { ToastViewport } from "@/features/status/ToastViewport";
import { anyDemoSource, useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";

// Globus (three.js) je dalec najvecji del kode, zato ga nalozimo loceno. Iskalnik in ostali
// vmesnik sta tako uporabna takoj, 3D prizor pa se pojavi, ko je pripravljen.
const GlobeCanvas = lazy(() =>
  import("@/features/globe/GlobeCanvas").then((module) => ({ default: module.GlobeCanvas })),
);

/** Oznaka, da so prikazani podatki iz vgrajenega mocka in ne iz pravih storitev. */
function DemoBadge() {
  const satelliteSource = useSettings((state) => state.satelliteSource);
  const notificationSource = useSettings((state) => state.notificationSource);
  if (!anyDemoSource({ satelliteSource, notificationSource })) {
    return null;
  }
  const scope =
    satelliteSource === "demo" && notificationSource === "demo"
      ? "both APIs"
      : satelliteSource === "demo"
        ? "satellite API"
        : "reminder API";
  return (
    <span
      className="chip border-mock/40 bg-mock/10 font-semibold uppercase tracking-wider text-mock"
      title={`Responses for ${scope} come from the built-in mock, not the real service.`}
    >
      <FlaskConical size={11} aria-hidden />
      Demo data · {scope}
    </span>
  );
}

/** Navodilo, ki je vidno, dokler uporabnik izbira lokacijo opazovalca na globusu. */
function PickModeHint() {
  const pickMode = useUi((state) => state.pickMode);
  const setPickMode = useUi((state) => state.setPickMode);

  useEffect(() => {
    if (!pickMode) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPickMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pickMode, setPickMode]);

  if (!pickMode) {
    return null;
  }
  return (
    <div role="status" className="glass flex animate-slide-up items-center gap-2.5 border-accent/40 px-3.5 py-2 text-[12px]">
      <MapPin size={14} className="text-accent" aria-hidden />
      <span>Click anywhere on Earth to set your observing location.</span>
      <button type="button" className="btn btn-sm" onClick={() => setPickMode(false)}>
        Cancel
      </button>
    </div>
  );
}

export function App() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-space-950">
      {/* 1. Globus v ozadju. Ce se 3D ne nalozi, ostane temno ozadje in vmesnik deluje naprej. */}
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <GlobeCanvas />
        </Suspense>
      </div>

      {/* 2. Zgornja vrstica. Vrstica sama ne lovi klikov (pointer-events-none), da je globus
             med gradniki se vedno mogoce vrteti; kliki delujejo samo na gradnikih. */}
      <header className="pointer-events-none absolute inset-x-4 top-4 z-30 flex items-start gap-3">
        <div className="pointer-events-auto flex h-11 shrink-0 items-center gap-2 pr-1">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-space-800/80 text-accent">
            <Orbit size={18} aria-hidden />
          </span>
          <h1 className="font-display text-[17px] font-semibold tracking-tight">Satellix</h1>
        </div>

        <div className="pointer-events-auto mx-auto w-full max-w-[600px] min-w-0">
          <SearchBar />
        </div>

        <div className="pointer-events-auto flex h-11 shrink-0 items-center gap-2">
          <DemoControls />
          <RemindersButton />
          <AccountButton />
        </div>
      </header>

      {/* 3. Obvestila o stanju pod iskalnikom. */}
      <div className="pointer-events-none absolute inset-x-0 top-[68px] z-20 flex flex-col items-center gap-2">
        <div className="pointer-events-auto">
          <DemoBadge />
        </div>
        <div className="pointer-events-auto">
          <RateLimitBanner />
        </div>
        <div className="pointer-events-auto">
          <PickModeHint />
        </div>
      </div>

      {/* 4. Stranska plosca izbranega satelita, dnevnik zahtevkov, opomniki in obvestila. */}
      <SidePanel />
      <RequestLogDock />
      <MyReminders />
      <ToastViewport />
    </div>
  );
}
