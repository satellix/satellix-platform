import { describe, expect, it } from "vitest";
import {
  firstError,
  scheduledTime,
  validateAltitude,
  validateDays,
  validateLatitude,
  validateLimit,
  validateLongitude,
  validateMinutesBefore,
  validateName,
  validateNoradId,
  validateNoradIdFilter,
  validateOffset,
} from "./validation";

describe("catalog filters (limits from the satellite API contract)", () => {
  it("accepts an empty name and rejects names over 32 characters", () => {
    expect(validateName("")).toBeNull();
    expect(validateName("STARLINK")).toBeNull();
    expect(validateName("x".repeat(32))).toBeNull();
    expect(validateName("x".repeat(33))).toMatch(/at most 32/);
    expect(validateName("   ")).not.toBeNull();
  });

  it("requires NORAD ID to be a whole number from 1 to 2147483647", () => {
    expect(validateNoradId("25544")).toBeNull();
    expect(validateNoradId("0")).toMatch(/at least 1/);
    expect(validateNoradId("2147483648")).toMatch(/at most/);
    expect(validateNoradId("abc")).toMatch(/whole number/);
    expect(validateNoradId("12.5")).toMatch(/whole number/);
  });

  it("treats an empty NORAD ID filter as valid because the parameter is optional", () => {
    expect(validateNoradIdFilter("")).toBeNull();
    expect(validateNoradIdFilter("abc")).not.toBeNull();
  });

  it("keeps the page size between 1 and 100 and the offset at 0 or more", () => {
    expect(validateLimit("1")).toBeNull();
    expect(validateLimit("100")).toBeNull();
    expect(validateLimit("0")).not.toBeNull();
    expect(validateLimit("101")).not.toBeNull();
    expect(validateOffset("0")).toBeNull();
    expect(validateOffset("-1")).not.toBeNull();
  });
});

describe("observer location and days", () => {
  it("checks the coordinate ranges", () => {
    expect(validateLatitude("46.0569")).toBeNull();
    expect(validateLatitude("-90")).toBeNull();
    expect(validateLatitude("90.01")).toMatch(/between -90 and 90/);
    expect(validateLatitude("north")).toMatch(/must be a number/);
    expect(validateLongitude("180")).toBeNull();
    expect(validateLongitude("-180.5")).not.toBeNull();
  });

  it("checks altitude (-500 to 10000 m) and days (1 to 10)", () => {
    expect(validateAltitude("295")).toBeNull();
    expect(validateAltitude("-501")).not.toBeNull();
    expect(validateAltitude("10001")).not.toBeNull();
    expect(validateDays("7")).toBeNull();
    expect(validateDays("11")).not.toBeNull();
    expect(validateDays("1.5")).not.toBeNull();
  });
});

describe("reminder lead time", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const passStart = "2026-12-23T12:30:00Z";

  it("accepts a lead time that leaves the notification in the future", () => {
    expect(validateMinutesBefore("15", passStart, now)).toBeNull();
    expect(validateMinutesBefore("29", passStart, now)).toBeNull();
  });

  it("rejects a lead time that puts the notification now or in the past", () => {
    // Natanko 30 minut pomeni cas posiljanja "zdaj", kar storitev zavrne (mora biti strogo v prihodnosti).
    expect(validateMinutesBefore("30", passStart, now)).toMatch(/already passed/);
    expect(validateMinutesBefore("45", passStart, now)).toMatch(/already passed/);
  });

  it("rejects zero, negative and non-numeric values", () => {
    expect(validateMinutesBefore("0", passStart, now)).toMatch(/at least 1/);
    expect(validateMinutesBefore("-5", passStart, now)).not.toBeNull();
    expect(validateMinutesBefore("soon", passStart, now)).toMatch(/whole number/);
  });

  it("previews the notification time", () => {
    expect(scheduledTime("15", passStart)?.toISOString()).toBe("2026-12-23T12:15:00.000Z");
    expect(scheduledTime("abc", passStart)).toBeNull();
    expect(scheduledTime("15", "not a date")).toBeNull();
  });
});

describe("firstError", () => {
  it("returns the first message or null when everything is valid", () => {
    expect(firstError(null, "second", "third")).toBe("second");
    expect(firstError(null, null)).toBeNull();
  });
});
