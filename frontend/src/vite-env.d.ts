/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Zacetni vir podatkov ob prvem obisku: "live" ali "demo". */
  readonly VITE_DEFAULT_DATA_SOURCE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
