/*
 * Dnevnik zahtevkov. Vsak klic API-ja se zapise sem (metoda, URL, statusna koda, trajanje),
 * da so statusne kode med demonstracijo vidne na enem mestu.
 */
import { create } from "zustand";
import type { ApiName, ResponseSource } from "@/api/problem";

export type RequestState = "pending" | "done" | "network-error" | "aborted";

export interface RequestLogEntry {
  id: string;
  api: ApiName;
  method: string;
  url: string;
  startedAt: number;
  state: RequestState;
  status: number | null;
  statusText: string;
  durationMs: number | null;
  /** null, dokler odgovora ni; potem dejanski vir odgovora. */
  source: ResponseSource | null;
  headers: Record<string, string>;
  requestBody: string | null;
  responseBody: string | null;
  errorMessage: string | null;
}

/** Omejitev prve storitve: 20 zahtevkov na minuto na IP (IPRateLimitFilter). */
export const RATE_LIMIT_PER_MINUTE = 20;
export const RATE_LIMIT_WINDOW_MS = 60_000;

const MAX_ENTRIES = 150;

interface RequestLogState {
  entries: RequestLogEntry[];
  start: (entry: RequestLogEntry) => void;
  finish: (id: string, patch: Partial<RequestLogEntry>) => void;
  clear: () => void;
}

export const useRequestLog = create<RequestLogState>((set) => ({
  entries: [],
  // Najnovejsi zapis je prvi, stare zapise odrezemo, da seznam ne raste v nedogled.
  start: (entry) => set((state) => ({ entries: [entry, ...state.entries].slice(0, MAX_ENTRIES) })),
  finish: (id, patch) =>
    set((state) => ({
      entries: state.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    })),
  clear: () => set({ entries: [] }),
}));

/**
 * Stevilo zahtevkov na satelitski API v zadnji minuti. To je le ocena: streznik steje v enem
 * skupnem fiksnem oknu, mi pa v drsecem oknu od "zdaj" nazaj. Mock odgovorov ne stejemo,
 * ker prave omejitve ne porabljajo.
 */
export function countRecentLiveRequests(entries: RequestLogEntry[], now: number = Date.now()): number {
  return entries.filter(
    (entry) =>
      entry.api === "satellite" &&
      entry.source !== "mock" &&
      entry.source !== "proxy" &&
      entry.state !== "aborted" &&
      now - entry.startedAt < RATE_LIMIT_WINDOW_MS,
  ).length;
}
