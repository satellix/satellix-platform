/*
 * Stanje prijave v nacinu "live": kdo je prijavljen prek Keycloaka.
 *
 * V tej shrambi so samo podatki za prikaz (ime, e-naslov). Zetonov tukaj NI: hrani jih knjiznica
 * oidc-client-ts, aplikacija pa do dostopnega zetona pride samo prek auth/auth.ts.
 */
import { create } from "zustand";

export interface AuthUser {
  /** Zahtevek `sub` iz zetona: stalni ID uporabnika v Keycloaku. Storitev po njem doloca lastnika. */
  subject: string;
  /** null, ce zeton e-naslova nima (npr. brez obsega "email"). */
  email: string | null;
  /** Zahtevek `email_verified`. Za ustvarjanje opomnika mora biti true, sicer storitev vrne 403. */
  emailVerified: boolean;
  /** Ime za prikaz: polno ime, sicer uporabnisko ime, sicer e-naslov. */
  displayName: string;
}

interface AuthState {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));
