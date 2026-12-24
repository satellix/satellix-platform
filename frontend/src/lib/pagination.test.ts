import { describe, expect, it } from "vitest";
import { offsetForPage, pageInfo, pageSlots } from "./pagination";

describe("pageInfo", () => {
  it("describes the first page", () => {
    expect(pageInfo(0, 20, 245, 20)).toEqual({ currentPage: 1, totalPages: 13, from: 1, to: 20 });
  });

  it("describes a shorter last page", () => {
    expect(pageInfo(240, 20, 245, 5)).toEqual({ currentPage: 13, totalPages: 13, from: 241, to: 245 });
  });

  it("reports zero rows and one page for an empty result", () => {
    expect(pageInfo(0, 20, 0, 0)).toEqual({ currentPage: 1, totalPages: 1, from: 0, to: 0 });
  });

  it("does not divide by zero when the limit is invalid", () => {
    expect(pageInfo(0, 0, 10, 10).totalPages).toBe(10);
  });
});

describe("offsetForPage", () => {
  it("converts a page number into an offset", () => {
    expect(offsetForPage(1, 20)).toBe(0);
    expect(offsetForPage(3, 20)).toBe(40);
    expect(offsetForPage(0, 20)).toBe(0);
  });
});

describe("pageSlots", () => {
  it("lists every page when there are only a few", () => {
    expect(pageSlots(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("keeps the first and last page and marks skipped ranges", () => {
    expect(pageSlots(6, 20)).toEqual([1, "gap", 5, 6, 7, "gap", 20]);
  });

  it("prints a single missing page instead of a gap", () => {
    expect(pageSlots(3, 20)).toEqual([1, 2, 3, 4, "gap", 20]);
    expect(pageSlots(18, 20)).toEqual([1, "gap", 17, 18, 19, 20]);
  });

  it("handles a single page", () => {
    expect(pageSlots(1, 1)).toEqual([1]);
  });
});
