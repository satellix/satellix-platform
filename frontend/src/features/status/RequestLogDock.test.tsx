import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRequestLog, type RequestLogEntry } from "@/state/requestLog";
import { RequestLogDock } from "./RequestLogDock";

let nextId = 1;

function seed(patch: Partial<RequestLogEntry>): void {
  useRequestLog.getState().start({
    id: `test-${nextId++}`,
    api: "satellite",
    method: "GET",
    url: "/api/satellite/satellites?limit=20",
    startedAt: Date.now(),
    state: "done",
    status: 200,
    statusText: "OK",
    durationMs: 42,
    source: "live",
    headers: { "content-type": "application/json" },
    requestBody: null,
    responseBody: '{"items":[],"totalItems":0}',
    errorMessage: null,
    ...patch,
  });
}

function seedTypicalLog(): void {
  seed({});
  seed({
    url: "/api/satellite/satellites/99999",
    status: 404,
    statusText: "Not Found",
    source: "mock",
    headers: { "content-type": "application/problem+json" },
    responseBody: '{"title":"Not Found","status":404,"detail":"Satellite with norad id 99999 not found"}',
  });
  seed({ url: "/api/satellite/satellites/25544/positions", state: "network-error", status: null, source: null });
  // Najnovejsi zapis: se caka na odgovor.
  seed({ url: "/api/notification/reminders", api: "notification", state: "pending", status: null, source: null });
}

async function openDock() {
  const user = userEvent.setup();
  render(<RequestLogDock />);
  await user.click(screen.getByRole("button", { name: /Show request log/ }));
  return { user, dock: screen.getByRole("region", { name: "Request log" }) };
}

describe("RequestLogDock", () => {
  it("shows the latest request in the collapsed pill", () => {
    seed({ url: "/api/satellite/satellites/99999", status: 404, statusText: "Not Found" });
    render(<RequestLogDock />);

    const pill = screen.getByRole("button", { name: /Show request log/ });
    expect(pill).toHaveTextContent("404");
    expect(pill).toHaveTextContent("/satellites/99999");
  });

  it("lists every request with its status", async () => {
    seedTypicalLog();
    const { dock } = await openDock();

    const rows = within(dock).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("Pending");
    expect(rows[1]).toHaveTextContent("ERR");
    expect(rows[2]).toHaveTextContent("404");
    expect(rows[2]).toHaveTextContent("mock");
    expect(rows[3]).toHaveTextContent("200");
  });

  it("expands a row to show headers and the pretty-printed body", async () => {
    seedTypicalLog();
    const { user, dock } = await openDock();
    const row = within(dock).getAllByRole("listitem")[2] as HTMLElement;
    const toggle = within(row).getByRole("button");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(row).toHaveTextContent("content-type: application/problem+json");
    expect(row.querySelector("pre")?.textContent).toContain('"detail": "Satellite with norad id 99999 not found"');
  });

  it("estimates the live request budget and ignores demo responses", async () => {
    seedTypicalLog();
    seed({});
    // Zahtevek izpred dveh minut ne steje vec.
    seed({ startedAt: Date.now() - 120_000 });
    await openDock();

    // Stejeta samo zivi satelitski zahtevki v zadnji minuti (ne mock 404, ne opomniki).
    expect(screen.getByTestId("request-budget")).toHaveTextContent("3 / 20");
  });

  it("remembers that it was open and can be cleared", async () => {
    seedTypicalLog();
    const { user } = await openDock();
    expect(window.localStorage.getItem("satellix.requestLog.open")).toBe("1");

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(useRequestLog.getState().entries).toHaveLength(0);
    expect(screen.getByText(/No requests yet/)).toBeInTheDocument();
  });
});
