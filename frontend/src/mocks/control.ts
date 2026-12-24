/*
 * Vklop demo nacina. Mock (service worker) nalozimo sele, ko ga res potrebujemo, da v nacinu
 * "live" ni del zacetnega paketa in ne more vplivati na prave zahtevke.
 */
import type { ApiName } from "@/api/problem";
import { useSettings, type DataSource } from "@/state/settings";

let workerReady: Promise<unknown> | null = null;

/** Zazene mock, ce se ni zagnan, in pocaka, da je pripravljen prestrezati zahtevke. */
export function ensureMockWorker(): Promise<unknown> {
  workerReady ??= import("./browser").then(({ worker }) =>
    worker.start({
      // Zahtevkov, ki jih mock ne pozna (slike, teksture, moduli), ne sme motiti.
      onUnhandledFrame: "bypass",
      quiet: true,
    }),
  );
  return workerReady;
}

/**
 * Zamenja vir podatkov za en API. Pri preklopu na "demo" najprej pocakamo na mock, sicer bi
 * prvi zahtevek usel do prave storitve. Vir je del kljucev v React Query, zato se mock in
 * pravi podatki v predpomnilniku ne pomesajo.
 */
export async function setDataSource(api: ApiName, source: DataSource): Promise<void> {
  if (source === "demo") {
    await ensureMockWorker();
  }
  const settings = useSettings.getState();
  if (api === "satellite") {
    settings.setSatelliteSource(source);
  } else {
    settings.setNotificationSource(source);
  }
}
