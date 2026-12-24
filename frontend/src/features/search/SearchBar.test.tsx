import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/api/queryClient";
import { useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { SearchBar } from "./SearchBar";
import { SEARCH_DEBOUNCE_MS } from "./useCatalogSearch";

// Mock v testih odgovori brez zakasnitve, cakamo pa na premor v tipkanju (450 ms).
const WAIT = { timeout: 2000 };

function renderSearchBar() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={queryClient}>
      <SearchBar />
    </QueryClientProvider>,
  );
  return { user, input: screen.getByRole("combobox", { name: "Search satellites by name" }) };
}

function catalogRequests() {
  return useRequestLog.getState().entries.filter((entry) => entry.url.startsWith("/api/satellite/satellites?") || entry.url === "/api/satellite/satellites");
}

function pagination() {
  return screen.getByRole("navigation", { name: "Pagination" });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

beforeEach(() => {
  useUi.setState({ selectedNoradId: null, selectedName: null });
});

describe("SearchBar", () => {
  it("sends no request until the search is opened", async () => {
    renderSearchBar();
    await sleep(50);
    expect(catalogRequests()).toHaveLength(0);
  });

  it("opens with the first page of the catalog and a visible 200", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);

    const listbox = await screen.findByRole("listbox", { name: "Satellites" }, WAIT);
    expect(within(listbox).getAllByRole("option")).toHaveLength(20);
    expect(pagination()).toHaveTextContent("1–20 of 245 satellites");
    expect(screen.getByTitle("HTTP 200 OK")).toBeInTheDocument();
    expect(screen.getByText(/Catalog synced/)).toBeInTheDocument();
  });

  it("filters by name after the user stops typing and sends only one request", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);

    await user.type(input, "starlink");

    await waitFor(() => expect(pagination()).toHaveTextContent("1–20 of 180 satellites"), WAIT);
    const nameRequests = catalogRequests().filter((entry) => entry.url.includes("name="));
    expect(nameRequests).toHaveLength(1);
    expect(nameRequests[0]?.url).toContain("name=starlink");
    expect(window.location.search).toContain("name=starlink");
  });

  it("goes to the next page and stores the offset in the URL", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);

    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() => expect(pagination()).toHaveTextContent("21–40 of 245 satellites"), WAIT);
    expect(window.location.search).toContain("offset=20");
  });

  it("starts from the search in the URL without waiting to be opened", async () => {
    window.history.replaceState(null, "", "/?name=oneweb&limit=10");
    renderSearchBar();

    await waitFor(() => expect(catalogRequests()).toHaveLength(1), WAIT);
    expect(catalogRequests()[0]?.url).toContain("name=oneweb");
    expect(catalogRequests()[0]?.url).toContain("limit=10");
  });

  it("explains an empty result", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await user.type(input, "no such sat");

    expect(
      await screen.findByText("No active satellites with a name containing “no such sat”.", {}, WAIT),
    ).toBeInTheDocument();
  });

  it("with checks on, shows the message for an invalid NORAD ID and sends nothing", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);
    const before = catalogRequests().length;

    await user.click(screen.getByRole("button", { name: /Filters/ }));
    await user.type(screen.getByLabelText("NORAD ID"), "abc");

    expect(screen.getByText("NORAD ID must be a whole number.")).toBeInTheDocument();
    await sleep(SEARCH_DEBOUNCE_MS + 250);
    expect(catalogRequests()).toHaveLength(before);
    expect(screen.getByText("Request not sent")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open #abc directly/ })).toBeDisabled();
  });

  it("with checks off, sends limit=500 and shows the server's 400 on the page size field", async () => {
    useSettings.setState({ clientChecks: false });
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);

    await user.click(screen.getByRole("button", { name: /Filters/ }));
    const pageSize = screen.getByLabelText("Page size");
    await user.clear(pageSize);
    await user.type(pageSize, "500");

    expect(
      await screen.findByText("Server: must be less than or equal to 100", {}, WAIT),
    ).toBeInTheDocument();
    expect(pageSize).toHaveAttribute("data-state", "error");
    expect(screen.getAllByTitle("HTTP 400 Bad Request").length).toBeGreaterThan(0);
    const sent = catalogRequests()[0];
    expect(sent?.url).toContain("limit=500");
    expect(sent?.status).toBe(400);
  });

  it("opens the chosen satellite with the keyboard", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    const listbox = await screen.findByRole("listbox", {}, WAIT);
    const first = within(listbox).getAllByRole("option")[0];
    const firstId = first?.textContent?.match(/#(\d+)/)?.[1];

    await user.keyboard("{ArrowDown}{Enter}");

    expect(useUi.getState().selectedNoradId).toBe(firstId);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("opens a satellite by clicking it", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await user.type(input, "ISS");
    const option = await screen.findByRole("option", { name: /ISS \(ZARYA\)/ }, WAIT);

    await user.click(option);

    expect(useUi.getState().selectedNoradId).toBe("25544");
    expect(useUi.getState().selectedName).toBe("ISS (ZARYA)");
  });

  it("offers to open an unknown NORAD ID directly", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await user.click(screen.getByRole("button", { name: /Filters/ }));
    await user.type(screen.getByLabelText("NORAD ID"), "99999");

    await user.click(screen.getByRole("button", { name: /Open #99999 directly/ }));

    expect(useUi.getState().selectedNoradId).toBe("99999");
  });

  it("shows a forced 503 as a problem card that can be retried", async () => {
    useSettings.getState().setForcedStatus(503);
    const { user, input } = renderSearchBar();
    await user.click(input);

    const alert = await screen.findByRole("alert", {}, WAIT);
    expect(alert).toHaveTextContent("Could not load the catalog");
    expect(within(alert).getByTitle("HTTP 503 Service Unavailable")).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: /Retry in|Try again/ })).toBeInTheDocument();
  });

  it("closes with Escape", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("closes with Escape from a filter field and returns focus to the search", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);
    await user.click(screen.getByRole("button", { name: /Filters/ }));
    await user.click(screen.getByLabelText("NORAD ID"));

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).toHaveFocus();
  });

  it("closes when the user clicks outside, for example on the globe", async () => {
    const { user, input } = renderSearchBar();
    await user.click(input);
    await screen.findByRole("listbox", {}, WAIT);

    await user.click(document.body);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
