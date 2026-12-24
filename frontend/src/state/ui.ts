/*
 * Stanje vmesnika, ki si ga delijo globus, iskalnik in stranska plosca:
 * izbrani satelit, lokacija opazovalca in nacin izbire tocke na globusu.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PassesRequest, VisualPass } from "@/api/queries";
import { readUrlParam, writeUrlParams } from "@/lib/urlState";

export type ObserverSource = "default" | "geolocation" | "globe" | "manual";

/**
 * Lokacija opazovalca za napoved preletov. Vrednosti so besedila, ker jih uporabnik lahko
 * ureja in jih ob izklopljenem preverjanju posljemo nespremenjene.
 */
export interface Observer {
  latitude: string;
  longitude: string;
  altitudeMeters: string;
  source: ObserverSource;
}

/** Ljubljana; koordinati sta primer iz OpenAPI pogodbe. */
export const DEFAULT_OBSERVER: Observer = {
  latitude: "46.0569",
  longitude: "14.5058",
  altitudeMeters: "295",
  source: "default",
};

/**
 * Prelet, za katerega uporabnik pravkar ustvarja opomnik (odprt dialog "Create reminder").
 *
 * Je v skupni shrambi in ne v stanju komponente zato, ker mora preziveti preusmeritev na
 * Keycloak: neprijavljen uporabnik izbere prelet, se prijavi in po vrnitvi ga mora izbrani
 * prelet pricakati (docs/notification-service.md, poglavje 2.1).
 */
export interface ReminderDraft {
  noradId: number;
  satelliteName: string;
  /** Zahteva, s katero je bil seznam preletov pridobljen; iste vrednosti gredo v POST /reminders. */
  request: PassesRequest;
  pass: VisualPass;
}

/** Zahteva kameri, naj se zapelje nad tocko. `nonce` se spremeni ob vsaki zahtevi. */
export interface FlyRequest {
  latitude: number;
  longitude: number;
  nonce: number;
}

interface UiState {
  /** NORAD ID izbranega satelita kot besedilo (iz URL-ja ali seznama); null = plosca zaprta. */
  selectedNoradId: string | null;
  /** Ime iz seznama, da ga plosca pokaze takoj, se preden pridejo podrobnosti. */
  selectedName: string | null;
  observer: Observer;
  /** Ko je vklopljen, klik na Zemljo nastavi lokacijo opazovalca. */
  pickMode: boolean;
  remindersOpen: boolean;
  /** null = dialog za nov opomnik je zaprt. */
  reminderDraft: ReminderDraft | null;
  flyRequest: FlyRequest | null;

  select: (noradId: string, name?: string | null) => void;
  clearSelection: () => void;
  setObserver: (observer: Partial<Observer>) => void;
  setPickMode: (enabled: boolean) => void;
  setRemindersOpen: (open: boolean) => void;
  setReminderDraft: (draft: ReminderDraft | null) => void;
  flyTo: (latitude: number, longitude: number) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      selectedNoradId: readUrlParam("sat"),
      selectedName: null,
      observer: DEFAULT_OBSERVER,
      pickMode: false,
      remindersOpen: false,
      reminderDraft: null,
      flyRequest: null,

      select: (noradId, name = null) => {
        writeUrlParams({ sat: noradId });
        // Osnutek opomnika pripada enemu satelitu; ob izbiri drugega ga zavrzemo.
        set((state) => ({
          selectedNoradId: noradId,
          selectedName: name,
          reminderDraft: String(state.reminderDraft?.noradId) === noradId ? state.reminderDraft : null,
        }));
      },
      clearSelection: () => {
        writeUrlParams({ sat: null });
        set({ selectedNoradId: null, selectedName: null, pickMode: false, reminderDraft: null });
      },
      setObserver: (observer) => set((state) => ({ observer: { ...state.observer, ...observer } })),
      setPickMode: (pickMode) => set({ pickMode }),
      setRemindersOpen: (remindersOpen) => set({ remindersOpen }),
      setReminderDraft: (reminderDraft) => set({ reminderDraft }),
      flyTo: (latitude, longitude) =>
        set((state) => ({
          flyRequest: { latitude, longitude, nonce: (state.flyRequest?.nonce ?? 0) + 1 },
        })),
    }),
    {
      name: "satellix.ui",
      version: 1,
      // Shranimo samo lokacijo opazovalca; izbrani satelit je ze v URL-ju.
      partialize: (state) => ({ observer: state.observer }),
    },
  ),
);
