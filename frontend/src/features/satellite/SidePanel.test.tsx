import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/server";
import { useUi } from "@/state/ui";
import { SidePanel } from "./SidePanel";
import { renderWithQuery, resetUi } from "./testUtils";

// V jsdom ni WebGL-a; 3D prizor zamenjamo s praznim, da test ne nalaga three.js.
vi.mock("./SatelliteHero3D", () => ({ default: () => null }));

function renderPanel(noradId: string) {
  resetUi(noradId);
  return renderWithQuery(<SidePanel />);
}

describe("SidePanel", () => {
  beforeEach(() => resetUi());

  it("renders nothing when no satellite is selected", () => {
    const { container } = renderWithQuery(<SidePanel />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the details of the selected satellite with a 200 badge", async () => {
    renderPanel("25544");

    const details = screen.getByRole("region", { name: "Catalog details" });
    expect(await within(details).findByText("1998-067A")).toBeInTheDocument();
    expect(within(details).getByTitle("HTTP 200 OK")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "ISS (ZARYA)" })).toBeInTheDocument();
    expect(screen.getByText("Illustrative model · ISS")).toBeInTheDocument();
  });

  it("shows a 404 problem card for a NORAD ID that is not in the catalog", async () => {
    renderPanel("999999");

    const details = screen.getByRole("region", { name: "Catalog details" });
    const alert = await within(details).findByRole("alert");
    expect(within(alert).getByText("This satellite is not in the catalog")).toBeInTheDocument();
    expect(within(alert).getByTitle("HTTP 404 Not Found")).toBeInTheDocument();
  });

  it("shows Unknown for catalog fields that are null", async () => {
    renderPanel("58001");

    const details = screen.getByRole("region", { name: "Catalog details" });
    await within(details).findByTitle("HTTP 200 OK");
    // Oznaka, lastnik, datum izstrelitve, obhodni cas in iz njega izpeljano stevilo obhodov.
    expect(within(details).getAllByText("Unknown")).toHaveLength(5);
  });

  it("keeps the details visible when the positions call fails with 503", async () => {
    server.use(
      http.get("*/api/satellite/satellites/:noradId/positions", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Service Unavailable", status: 503, detail: "N2YO API key is not configured." },
          { status: 503, headers: { "Content-Type": "application/problem+json", "X-Satellix-Mock": "1" } },
        ),
      ),
    );
    renderPanel("25544");

    const track = screen.getByRole("region", { name: "Live position" });
    const alert = await within(track).findByRole("alert");
    expect(within(alert).getByText("Could not load the live position")).toBeInTheDocument();
    expect(within(alert).getByTitle("HTTP 503 Service Unavailable")).toBeInTheDocument();

    const details = screen.getByRole("region", { name: "Catalog details" });
    expect(await within(details).findByText("1998-067A")).toBeInTheDocument();
    expect(within(details).getByTitle("HTTP 200 OK")).toBeInTheDocument();
  });

  it("shows the live position and centres the globe on the satellite", async () => {
    const user = userEvent.setup();
    renderPanel("25544");

    const track = screen.getByRole("region", { name: "Live position" });
    await within(track).findByTitle("HTTP 200 OK");
    expect(within(track).getByRole("progressbar", { name: "Track progress" })).toHaveAttribute("aria-valuemax", "290");

    await user.click(within(track).getByRole("button", { name: "Centre on satellite" }));
    expect(useUi.getState().flyRequest).not.toBeNull();
  });

  it("explains a stationary satellite instead of showing a progress bar and keeps Refresh", async () => {
    renderPanel("41866");

    const track = screen.getByRole("region", { name: "Live position" });
    await within(track).findByTitle("HTTP 200 OK");
    expect(within(track).getByText("Appears stationary.")).toBeInTheDocument();
    expect(within(track).queryByRole("progressbar")).not.toBeInTheDocument();

    // Tudi po koncu sledi (290 s) mora biti Refresh na voljo.
    const realNow = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(realNow + 300_000);
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(within(track).getByRole("button", { name: "Refresh" })).toBeEnabled();
    } finally {
      clock.mockRestore();
    }
  });

  it("asks for a refresh when the track has ended and starts a new one after it", async () => {
    const user = userEvent.setup();
    renderPanel("25544");

    const track = screen.getByRole("region", { name: "Live position" });
    await within(track).findByTitle("HTTP 200 OK");
    expect(within(track).queryByText(/Track ended/)).not.toBeInTheDocument();

    const realNow = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(realNow + 300_000);
    try {
      expect(await within(track).findByText("Track ended — refresh for a new prediction.")).toBeInTheDocument();

      await user.click(within(track).getByRole("button", { name: "Refresh position" }));

      // Nov odgovor ima nov cas prejema, zato sled spet tece od zacetka.
      await waitFor(() => expect(within(track).queryByText(/Track ended/)).not.toBeInTheDocument());
      expect(within(track).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    } finally {
      clock.mockRestore();
    }
  });

  it("closes with Escape, but not while picking a location on the globe", async () => {
    const user = userEvent.setup();
    renderPanel("25544");

    useUi.setState({ pickMode: true });
    await user.keyboard("{Escape}");
    expect(useUi.getState().selectedNoradId).toBe("25544");

    useUi.setState({ pickMode: false });
    await user.keyboard("{Escape}");
    expect(useUi.getState().selectedNoradId).toBeNull();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("lets Escape close an open reminder dialog without closing the panel", async () => {
    const user = userEvent.setup();
    renderPanel("25544");

    await user.click(screen.getByRole("button", { name: "Find visible passes" }));
    const [remind] = await screen.findAllByRole("button", { name: /^Remind me about the pass/ });
    if (remind === undefined) {
      throw new Error("Expected at least one pass.");
    }
    await user.click(remind);
    expect(screen.getByRole("dialog", { name: "Create reminder" })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useUi.getState().selectedNoradId).toBe("25544");
  });
});
