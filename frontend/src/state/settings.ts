/*
 * Nastavitve za demonstracijo (Demo controls). Shranijo se v localStorage, da ostanejo
 * po osvezitvi strani.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** "live" = prava mikrostoritev prek proxyja, "demo" = vgrajeni mock (MSW). */
export type DataSource = "live" | "demo";

/**
 * Identiteta v demo nacinu. Ker Keycloak se ni povezan, z njo pokazemo razliko med
 * 401 (ni prijave), 403 (nepotrjen e-naslov) in uspesnim klicem.
 */
export type DemoIdentity = "signed-out" | "unverified" | "verified";

/** Statusne kode, ki jih lahko v demo nacinu izsilimo za naslednji zahtevek. */
export const FORCEABLE_STATUSES = [400, 404, 409, 422, 429, 500, 502, 503] as const;
export type ForceableStatus = (typeof FORCEABLE_STATUSES)[number];

function defaultSource(): DataSource {
  return import.meta.env.VITE_DEFAULT_DATA_SOURCE === "demo" ? "demo" : "live";
}

interface SettingsState {
  satelliteSource: DataSource;
  notificationSource: DataSource;
  /** Ali vmesnik sam preveri vnose, preden jih poslje. Izklop omogoca prikaz pravih 400/422. */
  clientChecks: boolean;
  demoIdentity: DemoIdentity;
  /** Koda, ki jo mock vrne ob naslednjem zahtevku; nato se ponastavi. Se ne shrani. */
  forcedStatus: ForceableStatus | null;

  setSatelliteSource: (source: DataSource) => void;
  setNotificationSource: (source: DataSource) => void;
  setClientChecks: (enabled: boolean) => void;
  setDemoIdentity: (identity: DemoIdentity) => void;
  setForcedStatus: (status: ForceableStatus | null) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      satelliteSource: defaultSource(),
      notificationSource: defaultSource(),
      clientChecks: true,
      demoIdentity: "verified",
      forcedStatus: null,

      setSatelliteSource: (satelliteSource) => set({ satelliteSource }),
      setNotificationSource: (notificationSource) => set({ notificationSource }),
      setClientChecks: (clientChecks) => set({ clientChecks }),
      setDemoIdentity: (demoIdentity) => set({ demoIdentity }),
      setForcedStatus: (forcedStatus) => set({ forcedStatus }),
    }),
    {
      name: "satellix.settings",
      version: 1,
      // forcedStatus je enkratno dejanje, zato ga ne shranjujemo.
      partialize: (state) => ({
        satelliteSource: state.satelliteSource,
        notificationSource: state.notificationSource,
        clientChecks: state.clientChecks,
        demoIdentity: state.demoIdentity,
      }),
    },
  ),
);

/** Ali je vsaj en API v demo nacinu (takrat mora teci mock). */
export function anyDemoSource(state: Pick<SettingsState, "satelliteSource" | "notificationSource">): boolean {
  return state.satelliteSource === "demo" || state.notificationSource === "demo";
}
