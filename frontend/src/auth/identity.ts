/*
 * Kdo je uporabnik z vidika opomnikov - enako za oba vira podatkov.
 *
 * V nacinu "live" je to racun iz Keycloaka, v nacinu "demo" pa izbrana demo identiteta.
 * Komponente berejo samo to kljuko, zato jim ni treba vedeti, od kod identiteta prihaja, in se
 * v obeh nacinih obnasajo enako.
 */
import { useAuth } from "@/state/auth";
import { useSettings, type DataSource } from "@/state/settings";
import { DEMO_EMAIL } from "./auth";

export type Identity =
  | { mode: DataSource; signedIn: false }
  | {
      mode: DataSource;
      signedIn: true;
      email: string | null;
      /** Za ustvarjanje opomnika mora biti true, sicer storitev odgovori s 403. */
      emailVerified: boolean;
      displayName: string;
    };

export function useIdentity(): Identity {
  const mode = useSettings((state) => state.notificationSource);
  const demoIdentity = useSettings((state) => state.demoIdentity);
  const user = useAuth((state) => state.user);

  if (mode === "demo") {
    return demoIdentity === "signed-out"
      ? { mode, signedIn: false }
      : { mode, signedIn: true, email: DEMO_EMAIL, emailVerified: demoIdentity === "verified", displayName: "Demo user" };
  }
  return user === null
    ? { mode, signedIn: false }
    : { mode, signedIn: true, email: user.email, emailVerified: user.emailVerified, displayName: user.displayName };
}

/**
 * Del kljuca predpomnilnika za opomnike. Vsak uporabnik ima svoj kljuc, zato se seznam enega
 * uporabnika nikoli ne pokaze drugemu, ki se prijavi v istem zavihku.
 */
export function useIdentityKey(): string {
  const mode = useSettings((state) => state.notificationSource);
  const demoIdentity = useSettings((state) => state.demoIdentity);
  const subject = useAuth((state) => state.user?.subject ?? null);
  return mode === "demo" ? `demo:${demoIdentity}` : (subject ?? "anonymous");
}

/** Kaj uporabniku manjka, da bi storitev sprejela zahtevek. */
export type Missing = "sign-in" | "verified-email" | null;

/** Za branje in preklic opomnikov zadosca prijava. */
export function missingForReading(identity: Identity): Missing {
  return identity.signedIn ? null : "sign-in";
}

/** Za ustvarjanje opomnika je potreben se potrjen e-naslov (ADR-003). */
export function missingForCreating(identity: Identity): Missing {
  if (!identity.signedIn) {
    return "sign-in";
  }
  return identity.emailVerified ? null : "verified-email";
}
