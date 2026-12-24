import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./styles/tokens.css";
import { App } from "./App";
import { queryClient } from "./api/queryClient";
import { restoreReturnState } from "./auth/returnState";
import { onSessionEnded, startSession, type SessionStart } from "./auth/session";
import { toastInfo } from "./features/status/toasts";
import { useAuth } from "./state/auth";
import { ensureMockWorker } from "./mocks/control";
import { anyDemoSource, useSettings } from "./state/settings";

/**
 * Prijava se uredi pred prvim izrisom: ce se je stran nalozila kot vrnitev s Keycloaka, se koda
 * zamenja za zetone in naslov ocisti, se preden katerakoli komponenta prebere URL.
 */
async function startAuth(): Promise<void> {
  onSessionEnded(() => toastInfo("Your session has ended", "Sign in again to manage your reminders."));

  let started: SessionStart;
  try {
    started = await startSession();
  } catch {
    // Prijava ne sme prepreciti zagona: katalog in globus delujeta tudi brez nje.
    return;
  }
  if (started.kind !== "returned") {
    return;
  }

  restoreReturnState(started.returnState);
  const user = useAuth.getState().user;
  if (started.error !== null) {
    toastInfo("Sign-in was not completed", started.error);
  } else if (user !== null) {
    const who = user.email ?? user.displayName;
    if (started.actionStatus === "success" && user.emailVerified) {
      toastInfo("Email verified", `Reminders will be sent to ${who}.`);
    } else if (started.actionStatus === "cancelled") {
      toastInfo("Email verification was cancelled", `You are signed in as ${who}.`);
    } else {
      toastInfo("Signed in", `You are signed in as ${who}.`);
    }
  }
}

async function start(): Promise<void> {
  await startAuth();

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
