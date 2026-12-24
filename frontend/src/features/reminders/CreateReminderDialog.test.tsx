import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signIn } from "@/auth/session";
import { useAuth } from "@/state/auth";
import { useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { useToasts } from "@/features/status/toasts";
import { PassesSection } from "@/features/passes/PassesSection";
import { renderWithQuery, resetUi } from "@/features/satellite/testUtils";

// Prijava bi brskalnik preusmerila na Keycloak; v testih preverimo samo, da je bila zahtevana.
vi.mock("@/auth/session", async (original) => ({
  ...(await original<typeof import("@/auth/session")>()),
  signIn: vi.fn(() => Promise.resolve()),
}));

type User = ReturnType<typeof userEvent.setup>;

function reminderPosts(): number {
  return useRequestLog.getState().entries.filter((entry) => entry.api === "notification" && entry.method === "POST").length;
}

/** Poisce prelete za ISS in odpre dialog za ZADNJI prelet (prvi se lahko zacne ze cez 12 minut). */
async function openDialogForLastPass(user: User) {
  const buttons = await screen.findAllByRole("button", { name: /^Remind me about the pass/ });
  const last = buttons[buttons.length - 1];
  if (last === undefined) {
    throw new Error("Expected at least one pass.");
  }
  await user.click(last);
  return screen.getByRole("dialog", { name: "Create reminder" });
}

async function setup() {
  const user = userEvent.setup();
  resetUi("25544");
  renderWithQuery(<PassesSection satellite={{ noradId: 25544, name: "ISS (ZARYA)", nameKnown: true }} />);
  await user.click(screen.getByRole("button", { name: "Find visible passes" }));
  return user;
}

describe("CreateReminderDialog", () => {
  beforeEach(() => resetUi());

  it("creates a reminder (201), closes and shows the Location header in a toast", async () => {
    const user = await setup();
    const dialog = await openDialogForLastPass(user);

    expect(within(dialog).getByText("ISS (ZARYA)")).toBeInTheDocument();
    expect(within(dialog).getByText("demo.user@satellix.example")).toBeInTheDocument();
    expect(within(dialog).getByText(/You will be notified at/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Remind me")).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const [toast] = useToasts.getState().toasts;
    expect(toast?.title).toBe("Reminder created");
    expect(toast?.meta?.status).toBe(201);
    expect(toast?.description).toMatch(/Location: \/v1\/reminders\/[0-9a-f-]{36}/);
  });

  it("shows 409 in the dialog for a duplicate reminder", async () => {
    const user = await setup();
    let dialog = await openDialogForLastPass(user);
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    dialog = await openDialogForLastPass(user);
    await user.clear(within(dialog).getByLabelText("Remind me"));
    await user.type(within(dialog).getByLabelText("Remind me"), "20");
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 409 Conflict")).toBeInTheDocument();
    expect(within(alert).getByText("An active reminder already exists for this pass and location")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("with client checks off, shows the server's 422 on the minutes field", async () => {
    useSettings.setState({ clientChecks: false });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    const minutes = within(dialog).getByLabelText("Remind me");

    await user.clear(minutes);
    await user.type(minutes, "100000");
    expect(within(dialog).getByText(/^Sent as-is\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 422 Unprocessable Content")).toBeInTheDocument();
    expect(within(dialog).getByText("Server: Choose a shorter lead time.")).toBeInTheDocument();
    expect(minutes).toHaveAttribute("aria-invalid", "true");
  });

  it("with client checks on, blocks a reminder time that has already passed", async () => {
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    const minutes = within(dialog).getByLabelText("Remind me");

    await user.clear(minutes);
    await user.type(minutes, "100000");

    expect(within(dialog).getByText("That reminder time has already passed. Choose fewer minutes.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create reminder" })).toBeDisabled();
  });

  it("with client checks on, asks a signed-out user to sign in and sends nothing", async () => {
    useSettings.setState({ demoIdentity: "signed-out" });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);

    expect(within(dialog).getByText("Sign in to create this reminder")).toBeInTheDocument();
    // Izbrani prelet ostane viden, obrazca in gumba za oddajo pa ni.
    expect(within(dialog).getByText("ISS (ZARYA)")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Create reminder" })).not.toBeInTheDocument();
    expect(reminderPosts()).toBe(0);

    // V demo nacinu je "prijava" preklop demo identitete; obrazec se nato pokaze.
    await user.click(within(dialog).getByRole("button", { name: "Use the verified demo identity" }));
    expect(within(dialog).getByRole("button", { name: "Create reminder" })).toBeEnabled();
  });

  it("with client checks off, sends the request without a token and shows 401", async () => {
    useSettings.setState({ demoIdentity: "signed-out", clientChecks: false });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    expect(within(dialog).getByText(/you are signed out, so the service will answer 401/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 401 Unauthorized")).toBeInTheDocument();
    expect(within(alert).getByText("Sign in to create reminders")).toBeInTheDocument();
    expect(within(alert).getByText("You are not signed in.")).toBeInTheDocument();
    expect(reminderPosts()).toBe(1);
  });

  it("with client checks on, blocks an unverified email and sends nothing", async () => {
    useSettings.setState({ demoIdentity: "unverified" });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);

    expect(within(dialog).getByText("Verify your email address first")).toBeInTheDocument();
    expect(within(dialog).getByText("(not verified)")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create reminder" })).toBeDisabled();
    expect(reminderPosts()).toBe(0);
  });

  it("with client checks off, shows 403 when the email address is not verified", async () => {
    useSettings.setState({ demoIdentity: "unverified", clientChecks: false });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 403 Forbidden")).toBeInTheDocument();
    expect(within(alert).getByText("Your email address is not verified.")).toBeInTheDocument();
  });

  it("in live mode, Sign in leaves for Keycloak with the chosen pass saved for the return", async () => {
    useSettings.setState({ notificationSource: "live" });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);

    await user.click(within(dialog).getByRole("button", { name: "Sign in" }));

    const draft = useUi.getState().reminderDraft;
    expect(draft?.noradId).toBe(25544);
    expect(signIn).toHaveBeenCalledWith("login", expect.objectContaining({ reminderDraft: draft }));

    await user.click(within(dialog).getByRole("button", { name: "Create account" }));
    expect(signIn).toHaveBeenLastCalledWith("register", expect.anything());
  });

  it("in live mode, shows the signed-in account's email and offers to verify it", async () => {
    useSettings.setState({ notificationSource: "live" });
    useAuth.setState({
      user: { subject: "user-1", email: "ana@example.org", emailVerified: false, displayName: "Ana Novak" },
    });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);

    expect(within(dialog).getByText("ana@example.org")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create reminder" })).toBeDisabled();

    await user.click(within(dialog).getByRole("button", { name: "Verify email" }));
    expect(signIn).toHaveBeenLastCalledWith("verify-email", expect.anything());
  });

  it("closes with Escape and returns focus to the Remind me button", async () => {
    const user = await setup();
    const buttons = await screen.findAllByRole("button", { name: /^Remind me about the pass/ });
    const trigger = buttons[0];
    if (trigger === undefined) {
      throw new Error("Expected at least one pass.");
    }
    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
