import { describe, expect, it } from "vitest";
import { useUi, type ReminderDraft } from "@/state/ui";
import { captureReturnState, parseReturnState, restoreReturnState } from "./returnState";

const draft: ReminderDraft = {
  noradId: 25544,
  satelliteName: "ISS (ZARYA)",
  request: { latitude: "46.0569", longitude: "14.5058", altitudeMeters: "295", days: "5" },
  pass: { startTime: "2030-01-01T18:30:00Z", endTime: "2030-01-01T18:35:00Z", maxElevationDegrees: 61.2 },
};

describe("return state across the Keycloak redirect", () => {
  it("captures the query string, the open drawer and the reminder being created", () => {
    window.history.replaceState(null, "", "/?name=iss&sat=25544");
    useUi.setState({ remindersOpen: true, reminderDraft: draft });

    expect(captureReturnState()).toEqual({ search: "?name=iss&sat=25544", remindersOpen: true, reminderDraft: draft });
  });

  it("survives a JSON round trip (the library stores it as text)", () => {
    const state = { search: "?sat=25544", remindersOpen: false, reminderDraft: draft };
    expect(parseReturnState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("rejects anything that is not a saved state", () => {
    expect(parseReturnState(undefined)).toBeNull();
    expect(parseReturnState("?sat=1")).toBeNull();
    expect(parseReturnState({ search: 5 })).toBeNull();
    // Shranjena vrednost ne sme spremeniti poti ali izvora, samo query del.
    expect(parseReturnState({ search: "//evil.example/" })).toBeNull();
    expect(parseReturnState({ search: "/other?x=1" })).toBeNull();
  });

  it("drops a malformed draft but keeps the rest", () => {
    const broken = { ...draft, pass: { ...draft.pass, startTime: 42 } };
    expect(parseReturnState({ search: "", remindersOpen: "yes", reminderDraft: broken })).toEqual({
      search: "",
      remindersOpen: false,
      reminderDraft: null,
    });
  });

  it("restores the address, the selected satellite and the waiting pass", () => {
    window.history.replaceState(null, "", "/?state=abc&session_state=s&iss=x&code=123");

    restoreReturnState({ search: "?name=iss&sat=25544", remindersOpen: false, reminderDraft: draft });

    expect(window.location.pathname + window.location.search).toBe("/?name=iss&sat=25544");
    expect(useUi.getState().selectedNoradId).toBe("25544");
    expect(useUi.getState().selectedName).toBe("ISS (ZARYA)");
    expect(useUi.getState().reminderDraft).toEqual(draft);
  });

  it("reopens My reminders when the user signed in from there", () => {
    window.history.replaceState(null, "", "/?state=abc&code=123");
    restoreReturnState({ search: "", remindersOpen: true, reminderDraft: null });
    expect(useUi.getState().remindersOpen).toBe(true);
    expect(window.location.search).toBe("");
  });

  it("removes the sign-in parameters even when there is no usable state", () => {
    window.history.replaceState(null, "", "/?state=abc&code=123");

    restoreReturnState(null);

    expect(window.location.pathname + window.location.search).toBe("/");
    expect(useUi.getState().selectedNoradId).toBeNull();
    expect(useUi.getState().reminderDraft).toBeNull();
  });

  it("drops a draft that belongs to another satellite than the selected one", () => {
    restoreReturnState({ search: "?sat=20580", remindersOpen: false, reminderDraft: draft });
    expect(useUi.getState().selectedNoradId).toBe("20580");
    expect(useUi.getState().reminderDraft).toBeNull();
  });
});
