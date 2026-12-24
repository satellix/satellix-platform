import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notificationApi, unwrap } from "@/api/client";
import { useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { useToasts } from "@/features/status/toasts";
import { renderWithQuery, resetUi } from "@/features/satellite/testUtils";
import { MyReminders } from "./MyReminders";
import { RemindersButton } from "./RemindersButton";

function openDrawer() {
  resetUi();
  useUi.setState({ remindersOpen: true });
  return renderWithQuery(<MyReminders />);
}

/** Opomnik ustvarimo neposredno prek API-ja (mocka), da test preklica ni odvisen od preletov. */
async function createReminder(satelliteName: string) {
  const start = Date.now() + 2 * 60 * 60_000;
  await unwrap(
    notificationApi.POST("/reminders", {
      body: {
        noradId: 33591,
        satelliteName,
        latitude: 46.0569,
        longitude: 14.5058,
        altitudeMeters: 295,
        passStartTime: new Date(start).toISOString(),
        passEndTime: new Date(start + 5 * 60_000).toISOString(),
        maxElevationDegrees: 42.5,
        minutesBefore: 15,
      },
    }),
  );
}

describe("MyReminders", () => {
  beforeEach(() => resetUi());

  it("is not rendered and sends nothing while closed", () => {
    const { container } = renderWithQuery(<MyReminders />);
    expect(container).toBeEmptyDOMElement();
  });

  it("toggles from the My reminders button", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RemindersButton />);
    await user.click(screen.getByRole("button", { name: "My reminders" }));
    expect(useUi.getState().remindersOpen).toBe(true);
  });

  it("shows the seeded history with status chips and cancellation reasons", async () => {
    const user = userEvent.setup();
    openDrawer();
    const dialog = screen.getByRole("dialog", { name: /My reminders/ });

    expect(await within(dialog).findByText("No upcoming reminders")).toBeInTheDocument();
    expect(within(dialog).getByText("0 / 5 active")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("tab", { name: "History" }));

    const list = await within(dialog).findByRole("list", { name: "Reminder history" });
    expect(within(list).getByText("SENT")).toBeInTheDocument();
    expect(within(list).getAllByText("CANCELLED")).toHaveLength(2);
    expect(within(list).getByText("FAILED")).toBeInTheDocument();
    expect(within(list).getByText("Cancelled by you")).toBeInTheDocument();
    expect(within(list).getByText("Satellite left the catalog")).toBeInTheDocument();
    // Zakljucenih opomnikov ni mogoce preklicati.
    expect(within(list).queryByRole("button", { name: /^Cancel reminder/ })).not.toBeInTheDocument();
  });

  it("cancels a scheduled reminder (204) and moves it to History", async () => {
    const user = userEvent.setup();
    await createReminder("NOAA 19");
    openDrawer();
    const dialog = screen.getByRole("dialog", { name: /My reminders/ });

    const upcoming = await within(dialog).findByRole("list", { name: "Upcoming reminders" });
    expect(within(upcoming).getByText("NOAA 19")).toBeInTheDocument();
    expect(within(upcoming).getByText("SCHEDULED")).toBeInTheDocument();
    expect(within(dialog).getByText("1 / 5 active")).toBeInTheDocument();

    await user.click(within(upcoming).getByRole("button", { name: /^Cancel reminder for NOAA 19/ }));

    await waitFor(() => expect(useToasts.getState().toasts[0]?.title).toBe("Reminder cancelled"));
    expect(useToasts.getState().toasts[0]?.meta?.status).toBe(204);
    expect(await within(dialog).findByText("No upcoming reminders")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("tab", { name: "History" }));
    const history = await within(dialog).findByRole("list", { name: "Reminder history" });
    await waitFor(() => expect(within(history).getByText("NOAA 19")).toBeInTheDocument());
    expect(within(history).getAllByText("Cancelled by you")).toHaveLength(2);
  });

  it("selects the satellite and closes when its name is clicked", async () => {
    const user = userEvent.setup();
    await createReminder("NOAA 19");
    openDrawer();

    await user.click(await screen.findByRole("button", { name: "NOAA 19" }));

    expect(useUi.getState().selectedNoradId).toBe("33591");
    expect(useUi.getState().remindersOpen).toBe(false);
  });

  it("with client checks on, asks a signed-out user to sign in and sends nothing", async () => {
    const user = userEvent.setup();
    useSettings.setState({ demoIdentity: "signed-out" });
    openDrawer();
    const dialog = screen.getByRole("dialog", { name: /My reminders/ });

    expect(within(dialog).getByText("Sign in to see your reminders")).toBeInTheDocument();
    expect(within(dialog).queryByRole("tab")).not.toBeInTheDocument();
    expect(useRequestLog.getState().entries).toHaveLength(0);

    // Po "prijavi" (v demo nacinu preklop identitete) se seznam nalozi.
    await user.click(within(dialog).getByRole("button", { name: "Use the verified demo identity" }));
    expect(await within(dialog).findByText("No upcoming reminders")).toBeInTheDocument();
  });

  it("with client checks off, shows 401 with an explanation when signed out", async () => {
    useSettings.setState({ demoIdentity: "signed-out", clientChecks: false });
    openDrawer();
    const dialog = screen.getByRole("dialog", { name: /My reminders/ });

    const alert = await within(dialog).findByRole("alert");
    expect(within(alert).getByTitle("HTTP 401 Unauthorized")).toBeInTheDocument();
    expect(within(alert).getByText(/needs a signed-in user/)).toBeInTheDocument();
    expect(within(alert).getByText("You are not signed in.")).toBeInTheDocument();
    expect(within(dialog).queryByText(/\/ 5 active/)).not.toBeInTheDocument();
  });
});
