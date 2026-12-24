/*
 * Ilustracija na vrhu stranske plosce.
 *
 * Zakaj lenobno nalaganje (React.lazy): three.js in React Three Fiber sta velika in potrebujeta
 * WebGL. V tej datoteki ni nobenega uvoza iz three.js, zato se ostanek plosce izrise takoj,
 * tudi v testih (jsdom nima WebGL-a) in v brskalnikih brez WebGL-a. Tam ostane nadomestna slika.
 */
import { Component, lazy, Suspense, useSyncExternalStore, type ReactNode } from "react";
import { Satellite } from "lucide-react";
import { MODEL_LABELS, type ModelKind } from "./modelKind";

const SatelliteHero3D = lazy(() => import("./SatelliteHero3D"));

export const HERO_HEIGHT = 190;

interface SatelliteHeroProps {
  kind: ModelKind;
}

export function SatelliteHero({ kind }: SatelliteHeroProps) {
  const reducedMotion = usePrefersReducedMotion();
  const webgl = hasWebGL();

  return (
    <figure className="relative m-0 overflow-hidden" style={{ height: HERO_HEIGHT }}>
      <HeroBackdrop />
      {webgl ? (
        // key={kind}: ob menjavi satelita se prizor zgradi znova, napaka prejsnjega pa pozabi.
        <HeroErrorBoundary key={kind} fallback={<HeroPlaceholder />}>
          <Suspense fallback={<HeroPlaceholder loading />}>
            <SatelliteHero3D kind={kind} animate={!reducedMotion} />
          </Suspense>
        </HeroErrorBoundary>
      ) : (
        <HeroPlaceholder />
      )}
      <figcaption className="pointer-events-none absolute bottom-2 left-4 text-[10px] font-medium uppercase tracking-wider text-ink-faint">
        Illustrative model · {MODEL_LABELS[kind]}
      </figcaption>
    </figure>
  );
}

/** Mehko ozadje: zvezde, sij in rob Zemlje spodaj, da model ne visi v praznem. */
function HeroBackdrop() {
  return (
    <div aria-hidden className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 80% at 50% 45%, rgb(46 168 255 / 0.14), transparent 70%), linear-gradient(180deg, #050913 0%, #081124 100%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(1px 1px at 12% 22%, #fff, transparent), radial-gradient(1px 1px at 78% 14%, #cfe6ff, transparent), radial-gradient(1px 1px at 33% 68%, #fff, transparent), radial-gradient(1.5px 1.5px at 88% 52%, #fff, transparent), radial-gradient(1px 1px at 55% 32%, #9fc9ff, transparent), radial-gradient(1px 1px at 22% 85%, #fff, transparent), radial-gradient(1px 1px at 67% 80%, #fff, transparent), radial-gradient(1px 1px at 45% 10%, #fff, transparent)",
        }}
      />
      {/* Rob Zemlje: velik krog, katerega zgornji del se vidi na dnu slike. */}
      <div
        className="absolute left-1/2 h-[700px] w-[1100px] -translate-x-1/2 rounded-[50%]"
        style={{
          top: HERO_HEIGHT - 34,
          background: "radial-gradient(ellipse at 50% 0%, #1d4f86 0%, #0b2343 35%, #050913 70%)",
          boxShadow: "0 -6px 28px rgb(108 199 255 / 0.35), inset 0 2px 0 rgb(140 210 255 / 0.55)",
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[rgb(9_13_24)] to-transparent" />
    </div>
  );
}

function HeroPlaceholder({ loading = false }: { loading?: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
      <div className={`relative flex h-20 w-20 items-center justify-center ${loading ? "animate-pulse" : ""}`}>
        <div className="absolute inset-0 rounded-full border border-accent/20" />
        <div className="absolute inset-3 rounded-full border border-accent/10" />
        <Satellite size={34} strokeWidth={1.4} className="text-accent/80" />
      </div>
    </div>
  );
}

/** Ce WebGL ali prizor odpove, pokazemo nadomestno sliko in ne podremo cele plosce. */
class HeroErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

let webglSupport: boolean | null = null;

/**
 * Ali brskalnik zna WebGL. Rezultat si zapomnimo, ker vsak poskus ustvari nov kontekst.
 * Najprej preverimo, ali razred sploh obstaja: jsdom ga nima in bi ob getContext izpisal napako.
 */
function hasWebGL(): boolean {
  if (webglSupport !== null) {
    return webglSupport;
  }
  try {
    if (typeof window === "undefined" || !("WebGLRenderingContext" in window)) {
      webglSupport = false;
    } else {
      const canvas = document.createElement("canvas");
      webglSupport = canvas.getContext("webgl2") !== null || canvas.getContext("webgl") !== null;
    }
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** Uporabnik, ki v sistemu izklopi animacije, dobi model, ki miruje. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}
