import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Knjiznico OIDC nadomestimo s ponaredkom: testi preverjajo NASO logiko okoli nje (kdaj
 * obnovimo zeton, kaj objavimo v shrambo, kaj se zgodi ob napaki), ne pa Keycloaka.
 */
const oidc = vi.hoisted(() => ({
  settings: [] as Record<string, unknown>[],
  loaded: [] as ((user: unknown) => void)[],
  unloaded: [] as (() => void)[],
  getUser: vi.fn(),
  removeUser: vi.fn(),
  signinCallback: vi.fn(),
  signinRedirect: vi.fn(),
  signinSilent: vi.fn(),
  signoutRedirect: vi.fn(),
}));

vi.mock("oidc-client-ts", () => {
  class ErrorResponse extends Error {
    error: string | null;
    error_description: string | null;
    state: unknown;
    constructor(args: { error?: string; error_description?: string; userState?: unknown }) {
      super(args.error_description ?? args.error ?? "");
      this.error = args.error ?? null;
      this.error_description = args.error_description ?? null;
      this.state = args.userState;
    }
  }
  class UserManager {
    events = {
      addUserLoaded: (callback: (user: unknown) => void) => oidc.loaded.push(callback),
      addUserUnloaded: (callback: () => void) => oidc.unloaded.push(callback),
    };
    getUser = oidc.getUser;
    removeUser = oidc.removeUser;
    signinCallback = oidc.signinCallback;
    signinRedirect = oidc.signinRedirect;
    signinSilent = oidc.signinSilent;
    signoutRedirect = oidc.signoutRedirect;
    constructor(settings: Record<string, unknown>) {
      oidc.settings.push(settings);
    }
  }
  return { ErrorResponse, UserManager };
});

/*
 * src/test/setup.ts je modul seje ze nalozil s pravo knjiznico (prek mock streznika), zato bi
 * navaden uvoz dobil predpomnjeno razlicico brez ponaredka. Module zato nalozimo na novo.
 * Shrambo useAuth uvozimo iz iste sveze kopije, sicer bi gledali drug primerek kot seja.
 */
let session: typeof import("./session");
let useAuth: typeof import("@/state/auth").useAuth;
let ErrorResponse: typeof import("oidc-client-ts").ErrorResponse;

beforeAll(async () => {
  vi.resetModules();
  session = await import("./session");
  ({ useAuth } = await import("@/state/auth"));
  ({ ErrorResponse } = await import("oidc-client-ts"));
});

interface FakeUser {
  access_token: string;
  id_token: string;
  expires_in: number;
  state?: unknown;
  profile: Record<string, unknown>;
}

function fakeUser(overrides: Partial<FakeUser> = {}): FakeUser {
  return {
    access_token: "access-1",
    id_token: "id-1",
    expires_in: 300,
    profile: {
      sub: "user-1",
      email: "ana@example.org",
      email_verified: true,
      name: "Ana Novak",
      preferred_username: "ana",
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  // Prava knjiznica ob odstranitvi uporabnika sprozi dogodek "user unloaded".
  oidc.removeUser.mockImplementation(() => {
    oidc.unloaded.forEach((callback) => callback());
    return Promise.resolve();
  });
  oidc.getUser.mockResolvedValue(null);
  session.onSessionEnded(null);
  useAuth.setState({ user: null });
  window.history.replaceState(null, "", "/");
});

describe("isSignInCallback", () => {
  it("recognises Keycloak's success and error answers, and nothing else", () => {
    expect(session.isSignInCallback("?state=abc&session_state=s&iss=x&code=123")).toBe(true);
    expect(session.isSignInCallback("?error=access_denied&state=abc")).toBe(true);
    expect(session.isSignInCallback("?name=iss&sat=25544")).toBe(false);
    expect(session.isSignInCallback("?code=123")).toBe(false);
    expect(session.isSignInCallback("")).toBe(false);
  });
});

describe("session settings", () => {
  it("uses the code flow against the realm, returns to the exact app root and never calls userinfo", async () => {
    await session.startSession();
    expect(oidc.settings).toHaveLength(1);
    expect(oidc.settings[0]).toMatchObject({
      authority: "http://localhost:8082/realms/satellix",
      client_id: "satellix-web",
      redirect_uri: "http://localhost:5173/",
      post_logout_redirect_uri: "http://localhost:5173/",
      response_type: "code",
      scope: "openid profile email",
      automaticSilentRenew: false,
      loadUserInfo: false,
    });
  });
});

describe("startSession", () => {
  it("resumes a stored session", async () => {
    oidc.getUser.mockResolvedValue(fakeUser());

    expect(await session.startSession()).toEqual({ kind: "resumed" });
    expect(useAuth.getState().user).toEqual({
      subject: "user-1",
      email: "ana@example.org",
      emailVerified: true,
      displayName: "Ana Novak",
    });
    expect(oidc.signinCallback).not.toHaveBeenCalled();
  });

  it("starts signed out when nothing is stored", async () => {
    expect(await session.startSession()).toEqual({ kind: "resumed" });
    expect(useAuth.getState().user).toBeNull();
  });

  it("renews a stored session whose token has expired, or drops it when that fails", async () => {
    oidc.getUser.mockResolvedValue(fakeUser({ expires_in: -100 }));
    oidc.signinSilent.mockResolvedValueOnce(fakeUser({ access_token: "access-2" }));
    await session.startSession();
    expect(useAuth.getState().user?.subject).toBe("user-1");
    expect(oidc.removeUser).not.toHaveBeenCalled();

    oidc.signinSilent.mockRejectedValueOnce(new Error("invalid_grant"));
    await session.startSession();
    expect(oidc.removeUser).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().user).toBeNull();
  });

  it("exchanges the code on return from Keycloak and hands back the saved state", async () => {
    window.history.replaceState(null, "", "/?state=abc&session_state=s&iss=x&code=123");
    const returnState = { search: "?sat=25544" };
    oidc.signinCallback.mockResolvedValue(fakeUser({ state: returnState }));

    const started = await session.startSession();

    expect(oidc.signinCallback).toHaveBeenCalledTimes(1);
    expect(started).toEqual({ kind: "returned", returnState, error: null, actionStatus: null });
    expect(useAuth.getState().user?.email).toBe("ana@example.org");
  });

  it("reports the outcome of a requested action such as email verification", async () => {
    window.history.replaceState(null, "", "/?state=abc&code=123&kc_action_status=success");
    oidc.signinCallback.mockResolvedValue(fakeUser());

    expect(await session.startSession()).toMatchObject({ kind: "returned", actionStatus: "success" });
  });

  it("reports an error from Keycloak, keeps the saved state and stays signed out", async () => {
    window.history.replaceState(null, "", "/?error=access_denied&state=abc");
    const returnState = { search: "?name=iss" };
    oidc.signinCallback.mockRejectedValue(
      new ErrorResponse({ error: "access_denied", error_description: "User cancelled", userState: returnState } as never),
    );

    expect(await session.startSession()).toEqual({
      kind: "returned",
      returnState,
      error: "User cancelled",
      actionStatus: null,
    });
    expect(useAuth.getState().user).toBeNull();
  });

  it("treats a reused or unknown callback as a failed sign-in", async () => {
    window.history.replaceState(null, "", "/?state=old&code=used");
    oidc.signinCallback.mockRejectedValue(new Error("No matching state found in storage"));

    expect(await session.startSession()).toMatchObject({
      kind: "returned",
      returnState: null,
      error: "No matching state found in storage",
    });
  });

  it("maps a profile without a name or email", async () => {
    oidc.getUser.mockResolvedValue(fakeUser({ profile: { sub: "user-2", preferred_username: "bor" } }));
    await session.startSession();
    expect(useAuth.getState().user).toEqual({
      subject: "user-2",
      email: null,
      emailVerified: false,
      displayName: "bor",
    });
  });
});

describe("signIn and signOut", () => {
  it("passes the return state and the chosen mode to Keycloak", async () => {
    const returnState = { search: "?sat=25544" };

    await session.signIn("login", returnState);
    expect(oidc.signinRedirect).toHaveBeenLastCalledWith({ state: returnState });

    await session.signIn("register", returnState);
    expect(oidc.signinRedirect).toHaveBeenLastCalledWith({ state: returnState, prompt: "create" });

    await session.signIn("verify-email", returnState);
    expect(oidc.signinRedirect).toHaveBeenLastCalledWith({
      state: returnState,
      extraQueryParams: { kc_action: "VERIFY_EMAIL" },
    });
  });

  it("signs out locally even when Keycloak cannot be reached", async () => {
    oidc.getUser.mockResolvedValue(fakeUser());
    await session.startSession();
    oidc.signoutRedirect.mockRejectedValue(new Error("Failed to fetch"));

    await expect(session.signOut()).rejects.toThrow("Failed to fetch");
    expect(oidc.removeUser).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().user).toBeNull();
  });
});

describe("currentAccessToken", () => {
  it("is null when nobody is signed in", async () => {
    expect(await session.currentAccessToken()).toBeNull();
  });

  it("returns the access token (not the ID token) while it is valid", async () => {
    oidc.getUser.mockResolvedValue(fakeUser());
    expect(await session.currentAccessToken()).toBe("access-1");
    expect(oidc.signinSilent).not.toHaveBeenCalled();
  });

  it("renews a token that is about to expire, once for concurrent calls", async () => {
    oidc.getUser.mockResolvedValue(fakeUser({ expires_in: 10 }));
    oidc.signinSilent.mockResolvedValue(fakeUser({ access_token: "access-2" }));

    const tokens = await Promise.all([session.currentAccessToken(), session.currentAccessToken(), session.currentAccessToken()]);

    expect(tokens).toEqual(["access-2", "access-2", "access-2"]);
    expect(oidc.signinSilent).toHaveBeenCalledTimes(1);
  });

  it("ends the session when the token cannot be renewed", async () => {
    const ended = vi.fn();
    session.onSessionEnded(ended);
    oidc.getUser.mockResolvedValue(fakeUser());
    await session.startSession();
    oidc.getUser.mockResolvedValue(fakeUser({ expires_in: 0 }));
    oidc.signinSilent.mockRejectedValue(new Error("invalid_grant"));

    expect(await session.currentAccessToken()).toBeNull();
    expect(oidc.removeUser).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().user).toBeNull();
    expect(ended).toHaveBeenCalledTimes(1);
  });
});

describe("refreshSession", () => {
  it("asks for new tokens and publishes the new claims", async () => {
    oidc.getUser.mockResolvedValue(fakeUser({ profile: { sub: "user-1", email: "ana@example.org", email_verified: false } }));
    await session.startSession();
    expect(useAuth.getState().user?.emailVerified).toBe(false);

    const renewed = fakeUser();
    // Prava knjiznica po obnovi sprozi dogodek "user loaded".
    oidc.signinSilent.mockImplementation(() => {
      oidc.loaded.forEach((callback) => callback(renewed));
      return Promise.resolve(renewed);
    });

    expect(await session.refreshSession()).toBe(true);
    expect(useAuth.getState().user?.emailVerified).toBe(true);
  });

  it("does nothing when nobody is signed in", async () => {
    expect(await session.refreshSession()).toBe(false);
    expect(oidc.signinSilent).not.toHaveBeenCalled();
  });
});
