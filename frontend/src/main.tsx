import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./styles/tokens.css";
import { App } from "./App";
import { queryClient } from "./api/queryClient";
import { ensureMockWorker } from "./mocks/control";
import { anyDemoSource, useSettings } from "./state/settings";

async function start(): Promise<void> {
  // Ce je kateri od API-jev v demo nacinu, mora mock teci, PREDEN aplikacija poslje prvi
  // zahtevek. Sicer bi prvi klic usel do prave storitve in bi se pravi in demo podatki pomesali.
  if (anyDemoSource(useSettings.getState())) {
    await ensureMockWorker();
  }

  const container = document.getElementById("root");
  if (container === null) {
    throw new Error("Element #root is missing from index.html.");
  }

  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start();
