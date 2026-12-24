import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { renderWithQuery, resetUi } from "@/features/satellite/testUtils";
import { PassesSection } from "./PassesSection";

function renderPasses(noradId: number, name: string) {
  resetUi(String(noradId));
  return renderWithQuery(<PassesSection satellite={{ noradId, name, nameKnown: true }} />);
}

function passesRequests(): number {
  return useRequestLog.getState().entries.filter((entry) => entry.url.includes("/visual-passes")).length;
}

describe("PassesSection", () => {
  beforeEach(() => resetUi());

  it("sends nothing until Find visible passes is pressed, then lists passes with Remind me", async () => {
    const user = userEvent.setup();
    renderPasses(25544, "ISS (ZARYA)");
    expect(passesRequests()).toBe(0);

    await user.click(screen.getByRole("button", { name: "Find visible passes" }));

    const section = screen.getByRole("region", { name: "Visible passes" });
    expect(await within(section).findByTitle("HTTP 200 OK")).toBeInTheDocument();
    expect(within(section).getByRole("table")).toBeInTheDocument();
    expect(within(section).getAllByRole("button", { name: /^Remind me about the pass/ }).length).toBeGreaterThan(0);
    expect(passesRequests()).toBe(1);
  });

  it("shows a friendly empty state for a geostationary satellite", async () => {
    const user = userEvent.setup();
    renderPasses(41866, "GOES 16");

    await user.click(screen.getByRole("button", { name: "Find visible passes" }));

    expect(await screen.findByText("No visible passes in the next 7 days")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks the list as outdated after the location changes", async () => {
    const user = userEvent.setup();
    renderPasses(25544, "ISS (ZARYA)");
    await user.click(screen.getByRole("button", { name: "Find visible passes" }));
    await screen.findByRole("table");

    const latitude = screen.getByLabelText("Latitude");
    await user.clear(latitude);
    await user.type(latitude, "45");

    expect(screen.getByText(/These passes are for/)).toBeInTheDocument();
    expect(useUi.getState().observer.source).toBe("manual");
  });

  it("with client checks on, blocks an invalid latitude and sends nothing", async () => {
    const user = userEvent.setup();
    renderPasses(25544, "ISS (ZARYA)");

    const latitude = screen.getByLabelText("Latitude");
    await user.clear(latitude);
    await user.type(latitude, "123");

    expect(screen.getByText("Latitude must be between -90 and 90.")).toBeInTheDocument();
    expect(latitude).toHaveAttribute("aria-invalid", "true");
    const button = screen.getByRole("button", { name: "Find visible passes" });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(passesRequests()).toBe(0);
  });

  it("with client checks off, sends the invalid latitude and shows the server's 400 on the field", async () => {
    const user = userEvent.setup();
    useSettings.setState({ clientChecks: false });
    renderPasses(25544, "ISS (ZARYA)");

    const latitude = screen.getByLabelText("Latitude");
    await user.clear(latitude);
    await user.type(latitude, "123");
    expect(screen.getByText("Sent as-is. Latitude must be between -90 and 90.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Find visible passes" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByTitle("HTTP 400 Bad Request")).toBeInTheDocument();
    expect(screen.getByText("Server: must be less than or equal to 90")).toBeInTheDocument();
    expect(latitude).toHaveAttribute("aria-invalid", "true");
    expect(passesRequests()).toBe(1);
  });

  it("after returning from sign-in, reopens the waiting reminder and reloads the same passes", async () => {
    resetUi("25544");
    // To stanje po vrnitvi s Keycloaka nastavi auth/returnState.ts.
    useUi.setState({
      reminderDraft: {
        noradId: 25544,
        satelliteName: "ISS (ZARYA)",
        request: { latitude: "46.0569", longitude: "14.5058", altitudeMeters: "295", days: "3" },
        pass: {
          startTime: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
          endTime: new Date(Date.now() + 2 * 60 * 60_000 + 5 * 60_000).toISOString(),
          maxElevationDegrees: 61.2,
        },
      },
    });
    renderWithQuery(<PassesSection satellite={{ noradId: 25544, name: "ISS (ZARYA)", nameKnown: true }} />);

    const dialog = screen.getByRole("dialog", { name: "Create reminder" });
    expect(within(dialog).getByText("61.2°")).toBeInTheDocument();
    expect(screen.getByLabelText("Days ahead")).toHaveValue("3");
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(passesRequests()).toBe(1);
  });

  it("does not show another satellite's waiting reminder", () => {
    resetUi("20580");
    useUi.setState({
      reminderDraft: {
        noradId: 25544,
        satelliteName: "ISS (ZARYA)",
        request: { latitude: "46.0569", longitude: "14.5058", altitudeMeters: "295", days: "3" },
        pass: { startTime: "2030-01-01T18:30:00Z", endTime: "2030-01-01T18:35:00Z", maxElevationDegrees: 61.2 },
      },
    });
    renderWithQuery(<PassesSection satellite={{ noradId: 20580, name: "HST", nameKnown: true }} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(passesRequests()).toBe(0);
  });

  it("explains when the browser cannot share the location", async () => {
    const user = userEvent.setup();
    renderPasses(25544, "ISS (ZARYA)");

    await user.click(screen.getByRole("button", { name: "Use my location" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot share your location/);
  });
});
