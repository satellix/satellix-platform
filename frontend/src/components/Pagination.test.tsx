import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pagination } from "./Pagination";

function renderPagination(overrides: Partial<Parameters<typeof Pagination>[0]> = {}) {
  const onOffsetChange = vi.fn();
  render(
    <Pagination
      offset={40}
      limit={20}
      totalItems={245}
      itemsOnPage={20}
      hasNext
      nextOffset={60}
      onOffsetChange={onOffsetChange}
      noun="satellites"
      {...overrides}
    />,
  );
  return onOffsetChange;
}

describe("Pagination", () => {
  it("shows the range, the total and the current page", () => {
    renderPagination();
    expect(screen.getByText("41–60")).toBeInTheDocument();
    expect(screen.getByText("245")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
  });

  it("uses nextOffset from the API for the next page", async () => {
    const onOffsetChange = renderPagination({ nextOffset: 60 });
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onOffsetChange).toHaveBeenCalledWith(60);
  });

  it("goes to the previous, first, last and a numbered page", async () => {
    const onOffsetChange = renderPagination();
    await userEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onOffsetChange).toHaveBeenLastCalledWith(20);
    await userEvent.click(screen.getByRole("button", { name: "First page" }));
    expect(onOffsetChange).toHaveBeenLastCalledWith(0);
    await userEvent.click(screen.getByRole("button", { name: "Last page" }));
    expect(onOffsetChange).toHaveBeenLastCalledWith(240);
    await userEvent.click(screen.getByRole("button", { name: "Page 4" }));
    expect(onOffsetChange).toHaveBeenLastCalledWith(60);
  });

  it("disables next on the last page and previous on the first", () => {
    renderPagination({ offset: 240, itemsOnPage: 5, hasNext: false, nextOffset: null });
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Last page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
  });

  it("shows only the summary when everything fits on one page", () => {
    renderPagination({ offset: 0, totalItems: 3, itemsOnPage: 3, hasNext: false, nextOffset: null });
    expect(screen.getByText("1–3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
  });

  it("says so when there are no results", () => {
    renderPagination({ offset: 0, totalItems: 0, itemsOnPage: 0, hasNext: false, nextOffset: null });
    expect(screen.getByText("No satellites")).toBeInTheDocument();
  });
});
