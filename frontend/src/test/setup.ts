/*
 * Priprava testnega okolja. Testi ne klicejo pravih storitev: fetch prestreze MSW z istimi
 * handlerji kot demo nacin v brskalniku.
 */
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { queryClient } from "@/api/queryClient";
import { resetMockState } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { useAuth } from "@/state/auth";
import { useRateLimit } from "@/state/rateLimit";
import { useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";
import { DEFAULT_OBSERVER, useUi } from "@/state/ui";
import { useToasts } from "@/features/status/toasts";

// Neznan zahtevek v testu je napaka v testu, zato naj test pade in ne tiho uspe.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => {
  useSettings.setState({
    satelliteSource: "demo",
    notificationSource: "demo",
    clientChecks: true,
    demoIdentity: "verified",
    forcedStatus: null,
  });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockState();
  queryClient.clear();
  useRequestLog.getState().clear();
  useRateLimit.getState().clear();
  useToasts.setState({ toasts: [] });
  // Prijava (in seja knjiznice OIDC v sessionStorage) ne sme uhajati v naslednji test.
  useAuth.setState({ user: null });
  window.sessionStorage.clear();
  // Izbira satelita in opazovalec ne smeta uhajati iz enega testa v drugega.
  useUi.setState({
    selectedNoradId: null,
    selectedName: null,
    observer: DEFAULT_OBSERVER,
    pickMode: false,
    remindersOpen: false,
    reminderDraft: null,
    flyRequest: null,
  });
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterAll(() => server.close());
