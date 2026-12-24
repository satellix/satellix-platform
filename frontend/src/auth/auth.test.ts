import { describe, expect, it } from "vitest";
import { QueryObserver } from "@tanstack/react-query";
import { queryClient } from "@/api/queryClient";
import { queryKeys } from "@/api/queries";
import { useAuth, type AuthUser } from "@/state/auth";
import { useSettings } from "@/state/settings";
import { DEMO_TOKEN_UNVERIFIED, DEMO_TOKEN_VERIFIED, getAccessToken } from "./auth";
import { OIDC_AUTHORITY, OIDC_CLIENT_ID } from "./config";
import { missingForCreating, missingForReading, type Identity } from "./identity";

/**
 * Sejo zapisemo tja, kjer jo knjiznica OIDC hrani po prijavi (sessionStorage), in tako brez
 * ponaredkov preverimo celo pot: knjiznica -> auth/session.ts -> getAccessToken().
 */
function storeSession(accessToken: string): void {
  window.sessionStorage.setItem(
    `oidc.user:${OIDC_AUTHORITY}:${OIDC_CLIENT_ID}`,
    JSON.stringify({
      access_token: accessToken,
      id_token: "id-token",
      token_type: "Bearer",
      scope: "openid profile email",
      profile: { sub: "user-1" },
      expires_at: Math.floor(Date.now() / 1000) + 300,
    }),
  );
}

const ana: AuthUser = { subject: "user-1", email: "ana@example.org", emailVerified: true, displayName: "Ana Novak" };

describe("getAccessToken", () => {
  it("in live mode returns the Keycloak access token, or null when signed out", async () => {
    useSettings.setState({ notificationSource: "live" });
    expect(await getAccessToken()).toBeNull();

    storeSession("real-access-token");
    expect(await getAccessToken()).toBe("real-access-token");
  });

  it("in demo mode returns a demo token and never the real one", async () => {
    storeSession("real-access-token");

    useSettings.setState({ demoIdentity: "verified" });
    expect(await getAccessToken()).toBe(DEMO_TOKEN_VERIFIED);
    useSettings.setState({ demoIdentity: "unverified" });
    expect(await getAccessToken()).toBe(DEMO_TOKEN_UNVERIFIED);
    useSettings.setState({ demoIdentity: "signed-out" });
    expect(await getAccessToken()).toBeNull();
  });
});

describe("what a user is missing", () => {
  const signedOut: Identity = { mode: "live", signedIn: false };
  const unverified: Identity = { mode: "live", signedIn: true, email: "a@b.c", emailVerified: false, displayName: "A" };
  const verified: Identity = { ...unverified, emailVerified: true };

  it("reading needs a sign-in; creating also needs a verified email", () => {
    expect(missingForReading(signedOut)).toBe("sign-in");
    expect(missingForReading(unverified)).toBeNull();
    expect(missingForCreating(signedOut)).toBe("sign-in");
    expect(missingForCreating(unverified)).toBe("verified-email");
    expect(missingForCreating(verified)).toBeNull();
  });
});

describe("cached reminders", () => {
  it("are removed when the user signs out or another user signs in", () => {
    const key = queryKeys.reminderPage("live", ana.subject, "active", 0, 5);
    const demoKey = queryKeys.reminderPage("demo", "demo:verified", "active", 0, 5);
    // Opazovalec ohrani poizvedbo "v uporabi", kot bi jo odprt predal.
    const observer = new QueryObserver(queryClient, { queryKey: key, enabled: false });
    const unsubscribe = observer.subscribe(() => undefined);

    useAuth.setState({ user: ana });
    queryClient.setQueryData(key, { private: true });
    queryClient.setQueryData(demoKey, { demo: true });

    useAuth.setState({ user: null });

    expect(queryClient.getQueryData(key)).toBeUndefined();
    // Demo podatki niso vezani na pravo prijavo.
    expect(queryClient.getQueryData(demoKey)).toEqual({ demo: true });
    unsubscribe();
  });

  it("are kept when the same user's tokens are renewed", () => {
    const key = queryKeys.reminderPage("live", ana.subject, "active", 0, 5);
    useAuth.setState({ user: ana });
    queryClient.setQueryData(key, { private: true });

    useAuth.setState({ user: { ...ana, emailVerified: true } });

    expect(queryClient.getQueryData(key)).toEqual({ private: true });
  });
});
