import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setDataSource } from "@/mocks/control";
import { useSettings } from "@/state/settings";
import { DemoControls } from "./DemoControls";

// Pravi setDataSource zazene service worker, ki ga v jsdom ni; zato ga zamenjamo.
vi.mock("@/mocks/control", () => ({ setDataSource: vi.fn(() => Promise.resolve()) }));

async function openControls() {
  const user = userEvent.setup();
  render(<DemoControls />);
  await user.click(screen.getByRole("button", { name: "Demo controls" }));
  return { user, dialog: screen.getByRole("dialog", { name: "Demo controls" }) };
}

describe("DemoControls", () => {
  it("switches a data source through setDataSource", async () => {
    const { user } = await openControls();

    await user.click(screen.getByRole("radiogroup", { name: "Satellite API" }).querySelector("button") as HTMLElement);

    expect(vi.mocked(setDataSource)).toHaveBeenCalledWith("satellite", "live");
  });

  it("toggles client-side checks and marks the trigger", async () => {
    const { user } = await openControls();
    expect(screen.queryByTestId("demo-controls-indicator")).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Client-side checks" }));

    expect(useSettings.getState().clientChecks).toBe(false);
    expect(screen.getByText(/invalid values are sent as-is/)).toBeInTheDocument();
    expect(screen.getByTestId("demo-controls-indicator")).toBeInTheDocument();
  });

  it("arms and disarms a forced status", async () => {
    const { user } = await openControls();
    const button = screen.getByRole("button", { name: "503" });

    await user.click(button);
    expect(useSettings.getState().forcedStatus).toBe(503);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("503 Service Unavailable");

    await user.click(button);
    expect(useSettings.getState().forcedStatus).toBeNull();
  });

  it("disables forcing when both APIs are live", async () => {
    useSettings.setState({ satelliteSource: "live", notificationSource: "live" });
    await openControls();

    expect(screen.getByRole("button", { name: "503" })).toBeDisabled();
    expect(screen.getByText(/Switch an API to Demo to use this/)).toBeInTheDocument();
  });

  it("changes the demo identity", async () => {
    const { user } = await openControls();

    await user.click(screen.getByRole("radio", { name: "Signed out" }));

    expect(useSettings.getState().demoIdentity).toBe("signed-out");
    expect(screen.getByText(/401 Unauthorized/)).toBeInTheDocument();
  });

  it("closes with Escape and returns focus to the trigger", async () => {
    const { user } = await openControls();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Demo controls" })).toHaveFocus();
  });
});
