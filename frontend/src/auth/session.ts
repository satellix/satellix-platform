/*
 * Prijava prek Keycloaka z OpenID Connect: Authorization Code Flow s PKCE (ADR-003).
 *
 * Potek:
 *  1. signIn() preusmeri brskalnik na Keycloakovo prijavno stran. Knjiznica pred tem ustvari
 *     nakljucen "code verifier" in v naslov doda samo njegov odtis (code challenge, S256).
 *  2. Po prijavi Keycloak vrne brskalnik na http://localhost:5173/?code=...&state=...
 *  3. startSession() kodo zamenja za zetone (klic na token endpoint). Zraven poslje verifier;
 *     kdor bi kodo prestregel, je brez njega ne more unovciti. Zato javni odjemalec ne
 *     potrebuje gesla (client secret), ki ga v brskalniku tako ali tako ne bi mogli skriti.
 *
 * Zakaj knjiznica oidc-client-ts in ne lastna koda ali keycloak-js:
 *  - PKCE, preverjanje parametra state in zamenjavo kode je lahko narediti narobe;
 *  - govori standardni OIDC, zato ni vezana na Keycloak (ADR-003 zahteva OpenID Connect);
 *  - keycloak-js za obnovitev seje uporablja skriti iframe z dodatnim naslovom za vrnitev,
 *    realm pa dovoli en sam naslov. oidc-client-ts sejo hrani v sessionStorage zavihka.
 *
 * Zetoni so v sessionStorage: prezivijo osvezitev strani, ne pa zaprtja zavihka. Skripta, ki bi
 * jo napadalcu uspelo vriniti v stran (XSS), bi jih lahko prebrala; to je znana cena prijave
 * brez zalednega dela (BFF). Dostopni zeton zato velja kratko (Keycloak privzeto 5 minut).
 */
import { ErrorResponse, UserManager, type User } from "oidc-client-ts";
import { useAuth, type AuthUser } from "@/state/auth";
import { appRootUrl, OIDC_AUTHORITY, OIDC_CLIENT_ID } from "./config";

/** Zeton obnovimo, ce mu ostane manj kot toliko sekund: zahtevek ne sme poteci med potjo. */
const EXPIRY_MARGIN_SECONDS = 30;

let manager: UserManager | null = null;
let sessionEndedHandler: (() => void) | null = null;

/** UserManager ustvarimo sele ob prvi uporabi, da uvoz modula (npr. v testih) nicesar ne sprozi. */
function getManager(): UserManager {
  if (manager === null) {
    manager = new UserManager({
      authority: OIDC_AUTHORITY,
      client_id: OIDC_CLIENT_ID,
      redirect_uri: appRootUrl(),
      post_logout_redirect_uri: appRootUrl(),
      response_type: "code",
      // "openid" vklopi OIDC (ID zeton); "profile" in "email" dasta ime, email in email_verified.
      scope: "openid profile email",
      // Zeton obnovimo sami tik pred klicem (currentAccessToken). Samodejno obnavljanje v ozadju
      // bi sejo drzalo odprto, dokler je zavihek odprt, tudi ce uporabnika ni vec zraven.
      automaticSilentRenew: false,
      // Podatke o uporabniku preberemo iz ID zetona. Klic /userinfo iz brskalnika bi Keycloak
      // zavrnil (CORS), ker odjemalec v realmu nima obsega "web-origins".
      loadUserInfo: false,
    });
    // Vsako spremembo (prijava, obnovitev zetona, odjava) prepisemo v shrambo za prikaz.
    manager.events.addUserLoaded((user) => publish(user));
    manager.events.addUserUnloaded(() => publish(null));
  }
  return manager;
}

function firstNonBlank(...values: (string | undefined)[]): string | null {
  return values.find((value) => value !== undefined && value.trim() !== "") ?? null;
}

function toAuthUser(user: User): AuthUser {
  const { sub, email, email_verified: emailVerified, name, preferred_username: username } = user.profile;
  return {
    subject: sub,
    email: firstNonBlank(email),
    emailVerified: emailVerified === true,
    displayName: firstNonBlank(name, username, email) ?? "Signed in",
  };
}

function publish(user: User | null): void {
  useAuth.getState().setUser(user === null ? null : toAuthUser(user));
}

function describe(error: unknown): string {
  if (error instanceof ErrorResponse) {
    // Napaka, ki jo je vrnil Keycloak, npr. error=access_denied.
    return error.error_description ?? error.error ?? "The sign-in service returned an error.";
  }
  return error instanceof Error ? error.message : "Unknown error.";
}

/** Ali naslov vsebuje odgovor Keycloaka na prijavo (uspeh: code + state, napaka: error + state). */
export function isSignInCallback(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.has("state") && (params.has("code") || params.has("error"));
}

export type SessionStart =
  /** Obicajen zagon strani; morebitna obstojeca seja je obnovljena iz sessionStorage. */
  | { kind: "resumed" }
  /** Stran se je nalozila kot vrnitev s Keycloaka. */
  | {
      kind: "returned";
      /** Stanje, ki smo ga predali ob signIn(); obliko preveri auth/returnState.ts. */
      returnState: unknown;
      /** null = prijava je uspela. */
      error: string | null;
      /** Izid zahtevanega dejanja (kc_action), npr. "success" ali "cancelled" pri potrditvi e-naslova. */
      actionStatus: string | null;
    };

/**
 * Poklice se enkrat ob zagonu, PRED prvim izrisom (glej main.tsx). Koda za zamenjavo je za
 * enkratno uporabo; ce bi jo obdelala komponenta, bi jo React StrictMode v razvoju poslal
 * dvakrat in druga zamenjava bi koncala z napako.
 */
export async function startSession(): Promise<SessionStart> {
  const oidc = getManager();

  if (isSignInCallback(window.location.search)) {
    const actionStatus = new URLSearchParams(window.location.search).get("kc_action_status");
    try {
      const user = await oidc.signinCallback();
      publish(user ?? null);
      return { kind: "returned", returnState: user?.state, error: null, actionStatus };
    } catch (error) {
      // Neuspela vrnitev ne sme pokvariti seje, ki morda ze obstaja.
      publish(await oidc.getUser());
      return {
        kind: "returned",
        returnState: error instanceof ErrorResponse ? error.state : null,
        error: describe(error),
        actionStatus,
      };
    }
  }

  let user = await oidc.getUser();
  if (user !== null && isExpiring(user)) {
    // Zavihek je bil nekaj casa neaktiven. Ce Keycloakova seja se velja, dobimo nov zeton.
    user = await refresh();
    if (user === null) {
      await oidc.removeUser();
    }
  }
  publish(user);
  return { kind: "resumed" };
}

export type SignInMode =
  /** Keycloakova prijavna stran (na njej je tudi povezava za registracijo). */
  | "login"
  /** Naravnost na obrazec za registracijo (standardni parameter OIDC prompt=create). */
  | "register"
  /** Keycloak poslje potrditveno e-posto in pocaka na klik (application-initiated action). */
  | "verify-email";

/**
 * Preusmeri brskalnik na Keycloak. Obljuba se obicajno ne razresi, ker stran zapustimo;
 * zavrne se, ce Keycloak ni dosegljiv (knjiznica najprej prebere njegove koncne tocke).
 */
export async function signIn(mode: SignInMode, returnState: unknown): Promise<void> {
  await getManager().signinRedirect({
    state: returnState,
    ...(mode === "register" ? { prompt: "create" } : {}),
    ...(mode === "verify-email" ? { extraQueryParams: { kc_action: "VERIFY_EMAIL" } } : {}),
  });
}

/**
 * Odjava: zetone odstranimo iz brskalnika in koncamo tudi sejo v Keycloaku (end session
 * endpoint). Brez drugega koraka bi naslednji klik na "Sign in" uporabnika prijavil brez gesla.
 */
export async function signOut(): Promise<void> {
  const oidc = getManager();
  try {
    await oidc.signoutRedirect();
  } catch (error) {
    // Keycloak ni dosegljiv: vsaj lokalno uporabnika odjavimo, napako pa prepustimo klicatelju.
    await oidc.removeUser();
    throw error;
  }
}

function isExpiring(user: User): boolean {
  // expires_in je preostali cas veljavnosti dostopnega zetona v sekundah.
  return (user.expires_in ?? 0) <= EXPIRY_MARGIN_SECONDS;
}

let refreshing: Promise<User | null> | null = null;

/**
 * Z osvezilnim zetonom (refresh token) pridobi nov dostopni zeton, brez preusmeritve.
 * Vec hkratnih klicev si deli isto obljubo: Keycloak ob obnovi izda nov osvezilni zeton, zato
 * bi drugi vzporedni poskus s starim lahko padel.
 */
function refresh(): Promise<User | null> {
  refreshing ??= getManager()
    .signinSilent()
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Nastavi, kaj se zgodi, ko seja potece in je ni vec mogoce obnoviti (npr. obvestilo). */
export function onSessionEnded(handler: (() => void) | null): void {
  sessionEndedHandler = handler;
}

/**
 * Veljaven DOSTOPNI zeton (access token) ali null, ce uporabnik ni prijavljen.
 * Namenoma ne vracamo ID zetona: ta je namenjen aplikaciji, API pa preverja dostopnega, v
 * katerem je obcinstvo (aud) "notification-api".
 */
export async function currentAccessToken(): Promise<string | null> {
  const oidc = getManager();
  const user = await oidc.getUser();
  if (user === null) {
    return null;
  }
  if (!isExpiring(user)) {
    return user.access_token;
  }
  const renewed = await refresh();
  if (renewed === null) {
    // Seja v Keycloaku je potekla ali bila preklicana. Uporabnika odjavimo tudi tukaj, da
    // vmesnik ne kaze prijave, s katero bi vsak klic koncal s 401.
    await oidc.removeUser();
    sessionEndedHandler?.();
    return null;
  }
  return renewed.access_token;
}

/**
 * Takoj pridobi sveze zetone. Uporabno po potrditvi e-naslova v drugem zavihku: zahtevek
 * email_verified se v zetonu spremeni sele, ko Keycloak izda novega.
 */
export async function refreshSession(): Promise<boolean> {
  const oidc = getManager();
  if ((await oidc.getUser()) === null) {
    return false;
  }
  return (await refresh()) !== null;
}
