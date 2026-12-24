/*
 * Ko prva storitev odgovori s 429, si zapomnimo, do kdaj prosi, naj pocakamo (Retry-After).
 * Vmesnik takrat pokaze pasico z odstevanjem.
 */
import { create } from "zustand";

interface RateLimitState {
  /** Date.now() trenutek, ko lahko spet posiljamo; null, ce omejitev ni aktivna. */
  blockedUntil: number | null;
  block: (until: number) => void;
  clear: () => void;
}

export const useRateLimit = create<RateLimitState>((set) => ({
  blockedUntil: null,
  block: (until) => set({ blockedUntil: until }),
  clear: () => set({ blockedUntil: null }),
}));
