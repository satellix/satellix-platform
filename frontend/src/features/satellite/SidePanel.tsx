/*
 * Stranska plosca izbranega satelita: ilustracija, podrobnosti, trenutni polozaj in vidni preleti.
 *
 * Vsaka sekcija ima svoj klic, svoje stanje nalaganja in svojo statusno kodo. Tako napaka v eni
 * (npr. 503 pri preletih brez kljuca za N2YO) ne skrije podatkov drugih (podrobnosti z 200).
 */
import { useEffect } from "react";
import { X } from "lucide-react";
import { useSatelliteDetail } from "@/api/queries";
import { useUi } from "@/state/ui";
import { PassesSection, type PassesSatellite } from "@/features/passes/PassesSection";
import { DetailsSection } from "./DetailsSection";
import { LiveTrackSection } from "./LiveTrackSection";
import { SatelliteHero } from "./SatelliteHero";
import { pickModel } from "./modelKind";

export function SidePanel() {
  const selectedNoradId = useUi((state) => state.selectedNoradId);
  if (selectedNoradId === null) {
    return null;
  }
  // key: ob menjavi satelita se plosca zgradi na novo, zato se lokalno stanje (npr. zahteva za
  // prelete prejsnjega satelita) ne prenese in ne sprozi klica brez pritiska na gumb.
  return <SatellitePanel key={selectedNoradId} noradId={selectedNoradId} />;
}

function SatellitePanel({ noradId }: { noradId: string }) {
  const detailQuery = useSatelliteDetail(noradId);
  const selectedName = useUi((state) => state.selectedName);
  useEscapeToClose();

  const detail = detailQuery.data?.data;
  const numericId = /^\d+$/.test(noradId) ? Number(noradId) : null;
  // Dokler podrobnosti ne pridejo, uporabimo ime iz seznama (ce smo satelit izbrali tam).
  const name = detail?.name ?? selectedName;
  const satellite: PassesSatellite = {
    noradId: detail?.noradId ?? numericId,
    name: name ?? `NORAD ${noradId}`,
    nameKnown: name !== null,
  };

  return (
    <aside
      aria-labelledby="sat-panel-title"
      className="glass fixed bottom-4 right-4 top-[72px] z-20 flex w-[420px] animate-slide-in-right flex-col overflow-hidden max-[720px]:left-4 max-[720px]:w-auto"
    >
      <PanelHeader noradId={noradId} name={name} loading={detailQuery.isPending} />
      {/* relative: skriti elementi za bralnike zaslona (sr-only) so absolutno postavljeni; brez tega
          bi se merili na celo plosco in bi jo bilo mogoce pomakniti skupaj z glavo. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <SatelliteHero kind={pickModel(satellite.noradId, name)} />
        <DetailsSection query={detailQuery} />
        <LiveTrackSection />
        <PassesSection satellite={satellite} />
      </div>
    </aside>
  );
}

function PanelHeader({ noradId, name, loading }: { noradId: string; name: string | null; loading: boolean }) {
  const clearSelection = useUi((state) => state.clearSelection);
  return (
    <header className="flex items-start gap-3 border-b border-line bg-space-900/40 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="section-title text-[10px]">Selected satellite</p>
        <h2
          id="sat-panel-title"
          className="mt-0.5 truncate font-display text-[18px] font-semibold tracking-tight"
          title={name ?? undefined}
        >
          {name === null && loading ? (
            <span className="skeleton mt-1 block h-5 w-40" aria-label={`Loading NORAD ${noradId}`} />
          ) : (
            (name ?? `NORAD ${noradId}`)
          )}
        </h2>
        <span className="chip num mt-1.5 text-[11px]">NORAD {noradId}</span>
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-icon -mr-1 shrink-0"
        onClick={clearSelection}
        aria-label="Close satellite panel"
        title="Close (Esc)"
      >
        <X size={17} aria-hidden />
      </button>
    </header>
  );
}

/**
 * Escape zapre plosco, razen ce je odprto modalno okno (to Escape ustavi samo, glej Modal)
 * ali uporabnik izbira tocko na globusu (takrat Escape prekine samo izbiro).
 */
function useEscapeToClose(): void {
  const pickMode = useUi((state) => state.pickMode);
  const remindersOpen = useUi((state) => state.remindersOpen);
  const clearSelection = useUi((state) => state.clearSelection);

  useEffect(() => {
    // Vrednosti iz izrisa (ne getState): poslusalec za izbiro na globusu lahko ob isti tipki
    // pickMode ze izklopi, preden pride na vrsto ta poslusalec.
    if (pickMode || remindersOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pickMode, remindersOpen, clearSelection]);
}
