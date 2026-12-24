/*
 * 3D globus cez cel zaslon: Zemlja, okrasni sateliti, sled izbranega satelita, lokacija
 * opazovalca in kamera. App.tsx to komponento nalozi loceno (lazy), ker je three.js velik.
 *
 * Podatke (sled, ime) preberemo zunaj <Canvas> in jih podamo naprej kot props. <Canvas> je
 * locen React "koren", zato se ne zanasamo, da bi React Query kontekst segel vanj.
 */
import { Component, type ErrorInfo, type ReactNode, type RefObject, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import type { Group } from "three";
import { Globe2 } from "lucide-react";
import type { Track } from "@/lib/geo";
import { useSatelliteDetail } from "@/api/queries";
import { useSelectedTrack } from "@/features/tracking/useSelectedTrack";
import { useUi } from "@/state/ui";
import { CameraRig, INITIAL_CAMERA_POSITION } from "./CameraRig";
import { DummySatellites } from "./DummySatellites";
import { Earth, Starfield } from "./Earth";
import { ObserverPin, PickPreview, useLocationPicking } from "./ObserverPin";
import { SelectedSatellite } from "./SelectedSatellite";
import { isWebGLAvailable } from "./webgl";

export function GlobeCanvas() {
  // Preverimo enkrat ob prvem izrisu; WebGL se med delovanjem strani ne pojavi na novo.
  const [webglAvailable] = useState(isWebGLAvailable);
  if (!webglAvailable) {
    return <GlobeFallback />;
  }
  return (
    <GlobeErrorBoundary>
      <GlobeView />
    </GlobeErrorBoundary>
  );
}

/** Tiho obvestilo namesto globusa. Preostanek aplikacije (iskanje, plosca) deluje naprej. */
function GlobeFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-2 text-center text-ink-dim">
        <Globe2 size={28} className="text-ink-faint" aria-hidden />
        <p className="font-display text-[15px] font-medium text-ink">3D globe unavailable</p>
        <p className="text-[12px]">
          Your browser could not start WebGL. Searching the catalog, satellite details and reminders still work.
        </p>
      </div>
    </div>
  );
}

/**
 * Ce se med izrisom 3D prizora kaj sesuje (npr. graficni gonilnik zavrne kontekst), pokazemo
 * obvestilo namesto bele strani. Mejo napak (error boundary) lahko napisemo le kot razred.
 */
class GlobeErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn("The 3D globe failed to render.", error, info.componentStack);
  }

  render(): ReactNode {
    return this.state.failed ? <GlobeFallback /> : this.props.children;
  }
}

function GlobeView() {
  const selectedNoradId = useUi((state) => state.selectedNoradId);
  const selectedName = useUi((state) => state.selectedName);
  // Isti kljuki kot v stranski plosci, a samo za branje (readOnly): zahtevke poslje plosca,
  // globus pa rise iste podatke iz predpomnilnika in sam nikoli ne sprozi klica.
  const { track, receivedAt } = useSelectedTrack({ readOnly: true });
  const detail = useSatelliteDetail(selectedNoradId, { readOnly: true });
  const name = detail.data?.data.name ?? selectedName ?? (selectedNoradId !== null ? `NORAD ${selectedNoradId}` : null);
  // Prizor je skrit, dokler se teksture ne nalozijo, nato se mehko prikaze.
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);
  const labelRef = useRef<HTMLDivElement>(null);

  return (
    <div
      className="relative h-full w-full transition-opacity duration-1000 ease-out"
      style={{ opacity: ready ? 1 : 0 }}
    >
      <Canvas
        // flat = brez tonske preslikave: barve tekstur in poudarkov (#6cc7ff) ostanejo take,
        // kot so; svetlobo nadzorujemo sami v sencilnikih.
        flat
        // Gostota pikslov najvec 2: na zaslonih 3x bi bilo dela 2,25-krat vec za komaj viden ucinek.
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.01, far: 100, position: INITIAL_CAMERA_POSITION }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <Scene
          track={track}
          receivedAt={receivedAt}
          labelRef={labelRef}
          selected={selectedNoradId !== null}
          onReady={handleReady}
        />
      </Canvas>
      {name !== null && (
        // Oznaka izbranega satelita. Polozaj (transform) in vidnost ji v vsaki slicici nastavi
        // SelectedSatellite; zato tukaj nima prehoda za transform, le za prosojnost.
        <div
          ref={labelRef}
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 transition-opacity duration-200 select-none"
          style={{ opacity: 0 }}
        >
          <div className="ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-accent/40 bg-space-900/80 px-2 py-0.5 text-[11px] font-medium text-ink shadow-lg">
            {name}
          </div>
        </div>
      )}
    </div>
  );
}

interface SceneProps {
  track: Track | null;
  receivedAt: number | null;
  labelRef: RefObject<HTMLDivElement | null>;
  selected: boolean;
  onReady: () => void;
}

function Scene({ track, receivedAt, labelRef, selected, onReady }: SceneProps) {
  const previewRef = useRef<Group>(null);
  const pickingHandlers = useLocationPicking(previewRef);

  return (
    <>
      {/* Teksture se nalagajo asinhrono (Suspense); ostali deli prizora na to ne cakajo. */}
      <Suspense fallback={null}>
        <Starfield />
        <Earth pointerHandlers={pickingHandlers} />
        <ReadySignal onReady={onReady} />
      </Suspense>
      <DummySatellites />
      <ObserverPin />
      <PickPreview groupRef={previewRef} />
      {track !== null && receivedAt !== null && (
        <SelectedSatellite track={track} receivedAt={receivedAt} labelRef={labelRef} />
      )}
      <CameraRig track={track} receivedAt={receivedAt} selected={selected} />
    </>
  );
}

/** Izrise se sele, ko Suspense nad njim nehne cakati, torej ko so teksture nalozene. */
function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}
