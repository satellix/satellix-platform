/*
 * Nastavitve prijave prek Keycloaka (OpenID Connect).
 *
 * Privzete vrednosti se ujemajo z infra/keycloak/satellix-realm.json in z
 * %dev.quarkus.oidc.auth-server-url v Notification Service, zato lokalni zagon ne potrebuje
 * nobene datoteke .env. Vrednosti niso skrivnost: odjemalec "satellix-web" je javen (public
 * client) in nima gesla, varnost zagotavlja PKCE.
 */

function setting(value: string | undefined, fallback: string): string {
  return value !== undefined && value.trim() !== "" ? value.trim() : fallback;
}

/** Naslov realma. Knjiznica iz njega sama prebere koncne tocke (/.well-known/openid-configuration). */
export const OIDC_AUTHORITY = setting(import.meta.env.VITE_OIDC_AUTHORITY, "http://localhost:8082/realms/satellix");

/** clientId javnega odjemalca iz realma. */
export const OIDC_CLIENT_ID = setting(import.meta.env.VITE_OIDC_CLIENT_ID, "satellix-web");

/**
 * Naslov, na katerega Keycloak vrne uporabnika po prijavi in odjavi.
 *
 * Realm dovoli TOCNO "http://localhost:5173/" (redirectUris brez zvezdice), zato naslov nikoli
 * ne vsebuje query parametrov. Kje v aplikaciji je bil uporabnik, si zapomnimo posebej
 * (glej auth/returnState.ts) in po vrnitvi obnovimo.
 */
export function appRootUrl(): string {
  return `${window.location.origin}/`;
}

/** Keycloakova stran za urejanje racuna (ime, e-naslov, geslo). */
export function accountConsoleUrl(): string {
  return `${OIDC_AUTHORITY}/account/`;
}
