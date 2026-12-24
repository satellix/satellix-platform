import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSettings } from "@/state/settings";
import { useToasts } from "@/features/status/toasts";
import { PassesSection } from "@/features/passes/PassesSection";
import { renderWithQuery, resetUi } from "@/features/satellite/testUtils";

type User = ReturnType<typeof userEvent.setup>;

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

  it("shows 401 when signed out", async () => {
    useSettings.setState({ demoIdentity: "signed-out" });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 401 Unauthorized")).toBeInTheDocument();
    expect(within(alert).getByText("Sign in to create reminders")).toBeInTheDocument();
  });

  it("shows 403 when the email address is not verified", async () => {
    useSettings.setState({ demoIdentity: "unverified" });
    const user = await setup();
    const dialog = await openDialogForLastPass(user);
    await user.click(within(dialog).getByRole("button", { name: "Create reminder" }));

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 403 Forbidden")).toBeInTheDocument();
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
