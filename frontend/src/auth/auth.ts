/*
 * Edino mesto, kjer aplikacija pride do dostopnega zetona (access token) za Notification API.
 * Glavo Authorization doda api/client.ts; komponente zetona nikoli ne vidijo.
 *
 *  - vir "live": zeton prijavljenega uporabnika iz Keycloaka (auth/session.ts),
 *  - vir "demo": izmisljen zeton, ki ga prepozna samo vgrajeni mock.
 *
 * Vira se ne mesata: pravi zeton nikoli ne gre v mock, demo zeton pa nikoli v pravo storitev.
 */
import { useSettings } from "@/state/settings";
import { currentAccessToken } from "./session";

/** Zetona za demo nacin. Mock streznik ju prepozna; prava storitev bi ju zavrnila s 401. */
export const DEMO_TOKEN_VERIFIED = "demo.verified";
export const DEMO_TOKEN_UNVERIFIED = "demo.unverified";

export const DEMO_EMAIL = "demo.user@satellix.example";

/**
 * Vrne zeton za Notification API ali null, ce uporabnik ni prijavljen. Brez zetona klic
 * vseeno odide in storitev odgovori s 401, kar vmesnik prikaze.
 */
export async function getAccessToken(): Promise<string | null> {
  const { notificationSource, demoIdentity } = useSettings.getState();
  if (notificationSource !== "demo") {
    return currentAccessToken();
  }
  if (demoIdentity === "verified") {
    return DEMO_TOKEN_VERIFIED;
  }
  if (demoIdentity === "unverified") {
    return DEMO_TOKEN_UNVERIFIED;
  }
  return null;
}
