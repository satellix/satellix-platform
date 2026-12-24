/*
 * Edino mesto, kjer aplikacija pride do dostopnega zetona (access token).
 *
 * Keycloak/OIDC se ni povezan (ADR-003 predvideva Authorization Code Flow s PKCE). Ko bo,
 * se spremeni samo ta datoteka: getAccessToken() bo vrnil zeton iz OIDC knjiznice, klici
 * API-ja pa ostanejo enaki, ker glavo Authorization doda api/client.ts.
 */
import { useSettings } from "@/state/settings";

/** Zetona za demo nacin. Mock streznik ju prepozna; prava storitev bi ju zavrnila s 401. */
export const DEMO_TOKEN_VERIFIED = "demo.verified";
export const DEMO_TOKEN_UNVERIFIED = "demo.unverified";

export const DEMO_EMAIL = "demo.user@satellix.example";

/**
 * Vrne zeton za Notification API ali null, ce uporabnik ni prijavljen.
 * V nacinu "live" je trenutno vedno null, zato prava storitev odgovori s 401.
 */
export async function getAccessToken(): Promise<string | null> {
  const { notificationSource, demoIdentity } = useSettings.getState();
  if (notificationSource !== "demo") {
    return null;
  }
  if (demoIdentity === "verified") {
    return DEMO_TOKEN_VERIFIED;
  }
  if (demoIdentity === "unverified") {
    return DEMO_TOKEN_UNVERIFIED;
  }
  return null;
}
