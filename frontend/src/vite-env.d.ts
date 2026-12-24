/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Zacetni vir podatkov ob prvem obisku: "live" ali "demo". */
  readonly VITE_DEFAULT_DATA_SOURCE?: string;
  /** Naslov Keycloakovega realma, npr. http://localhost:8082/realms/satellix. */
  readonly VITE_OIDC_AUTHORITY?: string;
  /** clientId javnega odjemalca v realmu, npr. satellix-web. */
  readonly VITE_OIDC_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
