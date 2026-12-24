/*
 * Stanje v naslovu strani (query parametri). Iskanje in izbrani satelit sta v URL-ju, zato
 * ga je mogoce deliti ali osveziti, npr. /?name=starlink&offset=20&sat=25544.
 * Usmerjevalnika (router) ne potrebujemo, ker ima aplikacija en sam pogled.
 */

export function readUrlParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * Zapise parametre v URL brez nove vrstice v zgodovini brskalnika (replaceState), da gumb
 * "nazaj" ne hodi cez vsako crko iskanja. Vrednost null ali "" parameter odstrani.
 */
export function writeUrlParams(params: Record<string, string | null>): void {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(params)) {
    if (value === null || value === "") {
      url.searchParams.delete(name);
    } else {
      url.searchParams.set(name, value);
    }
  }
  window.history.replaceState(window.history.state, "", url);
}
