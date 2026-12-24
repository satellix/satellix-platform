/*
 * Dejanja racuna, ki jih sprozijo gumbi: prijava, registracija, potrditev e-naslova, odjava.
 * Tukaj se prijava (auth/session.ts) poveze z vmesnikom: pred odhodom na Keycloak posnamemo,
 * kje je uporabnik, napake pa pokazemo kot obvestilo.
 */
import { OIDC_AUTHORITY } from "@/auth/config";
import { captureReturnState } from "@/auth/returnState";
import { refreshSession, signIn, signOut, type SignInMode } from "@/auth/session";
import { useAuth } from "@/state/auth";
import { toastInfo } from "@/features/status/toasts";

/** Preusmeri na Keycloak. Ce ta ni dosegljiv, ostanemo na strani in to povemo. */
export async function startSignIn(mode: SignInMode = "login"): Promise<void> {
  try {
    await signIn(mode, captureReturnState());
  } catch {
    toastInfo(
      "Sign-in is not reachable",
      `Keycloak did not answer at ${OIDC_AUTHORITY}. Start it (docker compose in infra/) and try again.`,
    );
  }
}

export async function startSignOut(): Promise<void> {
  try {
    await signOut();
  } catch {
    toastInfo("Signed out in this tab", "Keycloak could not be reached, so its own session may still be active.");
  }
}

/**
 * Uporabnik je e-naslov potrdil drugje (npr. v drugem zavihku). Zahtevek email_verified v
 * zetonu se spremeni sele z novim zetonom, zato ga zahtevamo in povemo, kaj je v njem.
 */
export async function recheckEmail(): Promise<void> {
  const refreshed = await refreshSession();
  const user = useAuth.getState().user;
  if (!refreshed || user === null) {
    toastInfo("Your session has ended", "Sign in again to continue.");
  } else if (user.emailVerified) {
    toastInfo("Email verified", `Reminders will be sent to ${user.email ?? "your account's address"}.`);
  } else {
    toastInfo("Email is still not verified", "Open the link in the message Keycloak sent you, then try again.");
  }
}
