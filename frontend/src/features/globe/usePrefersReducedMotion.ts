/*
 * Ali je uporabnik v sistemu izbral "manj gibanja" (prefers-reduced-motion)?
 * Takrat globus ne vrti sam od sebe, kamera pa se ne pelje, ampak takoj skoci na cilj.
 */
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  // jsdom in starejsi brskalniki matchMedia nimajo; takrat predpostavimo, da animacije smejo teci.
  return typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches;
}

/** useSyncExternalStore poskrbi, da se komponenta ponovno izrise, ko uporabnik nastavitev spremeni. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
