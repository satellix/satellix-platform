/*
 * Testi mocka. Mock mora posnemati pravila pravih storitev, sicer bi demo nacin kazal
 * vedenje, ki ga zaledje nima. Zato preverimo iste statusne kode kot v pogodbah.
 */
import { describe, expect, it } from "vitest";
import { notificationApi, satelliteApi, unwrap } from "@/api/client";
import { ApiError } from "@/api/problem";
import type { components as SatelliteComponents } from "@/api/generated/satellite";
import type { components as NotificationComponents } from "@/api/generated/notification";
import { useSettings } from "@/state/settings";

type SatellitesPage = SatelliteComponents["schemas"]["SatellitesPage"];
type SatellitePositions = SatelliteComponents["schemas"]["SatellitePositions"];
type VisualPassesResult = SatelliteComponents["schemas"]["VisualPassesResult"];
type Reminder = NotificationComponents["schemas"]["Reminder"];
type RemindersPage = NotificationComponents["schemas"]["RemindersPage"];
type CreateReminderRequest = NotificationComponents["schemas"]["CreateReminderRequest"];

const MINUTE = 60_000;
const DAY = 86_400_000;

async function failure(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the call to fail.");
}

function listSatellites(query: Record<string, string | number>) {
  return unwrap<SatellitesPage>(satelliteApi.GET("/satellites", { params: { query: query as never } }));
}

/** Veljaven zahtevek za opomnik; prelet se zacne cez `startInMinutes` minut. */
function reminderBody(overrides: Partial<CreateReminderRequest> = {}, startInMinutes = 120): CreateReminderRequest {
  const start = Date.now() + startInMinutes * MINUTE;
  return {
    noradId: 25544,
    satelliteName: "ISS (ZARYA)",
    latitude: 46.0569,
    longitude: 14.5058,
    altitudeMeters: 295,
    passStartTime: new Date(start).toISOString(),
    passEndTime: new Date(start + 6 * MINUTE).toISOString(),
    maxElevationDegrees: 58.4,
    minutesBefore: 15,
    ...overrides,
  };
}

function createReminder(body: CreateReminderRequest) {
  return unwrap<Reminder>(notificationApi.POST("/reminders", { body }));
}

function listReminders(scope: "active" | "history") {
  return unwrap<RemindersPage>(notificationApi.GET("/reminders", { params: { query: { scope } } }));
}

describe("mock satellite API", () => {
  it("pages the catalog and reports navigation fields like the service", async () => {
    const first = await listSatellites({ limit: 20 });
    expect(first.data.totalItems).toBe(245);
    expect(first.data.items).toHaveLength(20);
    expect(first.data.hasNext).toBe(true);
    expect(first.data.nextOffset).toBe(20);

    const last = await listSatellites({ limit: 20, offset: 240 });
    expect(last.data.items).toHaveLength(5);
    expect(last.data.hasNext).toBe(false);
    expect(last.data.nextOffset).toBeNull();
  });

  it("filters by name (case insensitive substring) and exact NORAD ID, combined with AND", async () => {
    const byName = await listSatellites({ name: "starlink", limit: 100 });
    expect(byName.data.totalItems).toBe(180);

    const byId = await listSatellites({ noradId: 25544 });
    expect(byId.data.items).toEqual([{ noradId: 25544, name: "ISS (ZARYA)" }]);

    const both = await listSatellites({ noradId: 25544, name: "starlink" });
    expect(both.data.items).toEqual([]);
    expect(both.meta.status).toBe(200);
  });

  it("sorts by name descending with NORAD ID as tie breaker", async () => {
    const page = await listSatellites({ sort: "-name", limit: 3 });
    const names = page.data.items.map((item) => item.name);
    expect(names).toEqual([...names].sort().reverse());
  });

  it("answers 400 for a non-numeric parameter, an out-of-range value and an unknown sort", async () => {
    const notANumber = await failure(listSatellites({ limit: "abc" }));
    expect(notANumber.status).toBe(400);
    expect(notANumber.detail).toMatch(/Number Format/);

    const outOfRange = await failure(listSatellites({ limit: 0, offset: -1 }));
    expect(outOfRange.fieldErrors.map((item) => item.pointer)).toEqual(["#/query/offset", "#/query/limit"]);

    const badSort = await failure(listSatellites({ sort: "owner" }));
    expect(badSort.detail).toMatch(/sort must be one of/);
  });

  it("returns the current position and at most 29 future points", async () => {
    const result = await unwrap<SatellitePositions>(
      satelliteApi.GET("/satellites/{noradId}/positions", { params: { path: { noradId: 25544 } } }),
    );
    expect(result.data.trajectory).toHaveLength(29);
    expect(result.data.currentPosition.altitudeKm).toBeGreaterThan(350);
    expect(result.data.currentPosition.altitudeKm).toBeLessThan(450);
  });

  it("requires latitude and longitude for visual passes", async () => {
    const error = await failure(
      unwrap(
        satelliteApi.GET("/satellites/{noradId}/visual-passes", {
          params: { path: { noradId: 25544 }, query: {} as never },
        }),
      ),
    );
    expect(error.status).toBe(400);
    expect(error.fieldErrors.map((item) => item.pointer)).toEqual(["#/query/latitude", "#/query/longitude"]);
  });

  it("returns future passes sorted by start time, and an empty list (200) for a geostationary satellite", async () => {
    const passes = (satelliteId: number) =>
      unwrap<VisualPassesResult>(
        satelliteApi.GET("/satellites/{noradId}/visual-passes", {
          params: { path: { noradId: satelliteId }, query: { latitude: 46.0569, longitude: 14.5058, days: 7 } },
        }),
      );

    const iss = await passes(25544);
    const starts = iss.data.passes.map((pass) => Date.parse(pass.startTime));
    expect(starts.length).toBeGreaterThan(0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts.every((start) => start > Date.now() && start < Date.now() + 7 * DAY)).toBe(true);
    expect(iss.data.passes.every((pass) => pass.maxElevationDegrees >= 10)).toBe(true);

    const geostationary = await passes(41866);
    expect(geostationary.meta.status).toBe(200);
    expect(geostationary.data.passes).toEqual([]);
  });
});

describe("mock notification API (rules of ReminderService)", () => {
  it("creates a reminder with 201, a Location header and the computed scheduledAt", async () => {
    const body = reminderBody();
    const result = await createReminder(body);

    expect(result.meta.status).toBe(201);
    expect(result.meta.headers.location).toBe(`/v1/reminders/${result.data.id}`);
    expect(result.data.status).toBe("SCHEDULED");
    expect(Date.parse(result.data.scheduledAt)).toBe(Date.parse(body.passStartTime) - 15 * MINUTE);
  });

  it("answers 401 without a token and 403 for an unverified email", async () => {
    useSettings.getState().setDemoIdentity("signed-out");
    expect((await failure(createReminder(reminderBody()))).status).toBe(401);

    useSettings.getState().setDemoIdentity("unverified");
    const forbidden = await failure(createReminder(reminderBody()));
    expect(forbidden.status).toBe(403);
    // Brez potrjenega naslova je branje se vedno dovoljeno.
    expect((await listReminders("active")).meta.status).toBe(200);
  });

  it("answers 422 when the notification time would not be in the future", async () => {
    const error = await failure(createReminder(reminderBody({ minutesBefore: 30 }, 20)));
    expect(error.status).toBe(422);
    expect(error.detail).toBe("The scheduled time must be in the future");
    expect(error.fieldErrors).toEqual([{ pointer: "#/minutesBefore", detail: "Choose a shorter lead time." }]);
  });

  it("answers 422 for a pass more than 10 days away or one that ends before it starts", async () => {
    const tooFar = await failure(createReminder(reminderBody({}, 11 * 24 * 60)));
    expect(tooFar.status).toBe(422);
    expect(tooFar.detail).toMatch(/within the next 10 days/);

    const body = reminderBody();
    const backwards = await failure(createReminder({ ...body, passEndTime: body.passStartTime }));
    expect(backwards.status).toBe(422);
    expect(backwards.detail).toBe("The pass must end after it starts");
  });

  it("answers 422 with field errors for values outside the schema", async () => {
    const error = await failure(createReminder(reminderBody({ latitude: 123, minutesBefore: 0 })));
    expect(error.status).toBe(422);
    expect(error.fieldErrors.map((item) => item.pointer)).toEqual(["#/latitude", "#/minutesBefore"]);
  });

  it("answers 409 for a duplicate pass even with a different lead time", async () => {
    const body = reminderBody();
    await createReminder(body);

    const duplicate = await failure(createReminder({ ...body, minutesBefore: 5 }));
    expect(duplicate.status).toBe(409);
    expect(duplicate.detail).toMatch(/already exists/);

    // Druga lokacija je drug prelet, zato je dovoljena.
    const elsewhere = await createReminder({ ...body, latitude: 46.5547 });
    expect(elsewhere.meta.status).toBe(201);
  });

  it("answers 409 for the sixth active reminder", async () => {
    for (let index = 0; index < 5; index++) {
      await createReminder(reminderBody({}, 120 + index * 30));
    }
    const sixth = await failure(createReminder(reminderBody({}, 600)));
    expect(sixth.status).toBe(409);
    expect(sixth.detail).toBe("You can have at most 5 active reminders");
  });

  it("cancels a scheduled reminder with 204 and moves it to history", async () => {
    const created = await createReminder(reminderBody());
    const cancel = (id: string) =>
      unwrap<undefined>(notificationApi.DELETE("/reminders/{reminderId}", { params: { path: { reminderId: id } } }));

    const cancelled = await cancel(created.data.id);
    expect(cancelled.meta.status).toBe(204);
    expect((await listReminders("active")).data.totalItems).toBe(0);

    const history = await listReminders("history");
    const entry = history.data.items.find((item) => item.id === created.data.id);
    expect(entry?.status).toBe("CANCELLED");
    expect(entry?.cancellationReason).toBe("USER_REQUESTED");

    // Ze preklican opomnik ni vec SCHEDULED -> 409; neznan -> 404; neveljaven UUID -> 400.
    expect((await failure(cancel(created.data.id))).status).toBe(409);
    expect((await failure(cancel("00000000-0000-4000-8000-000000000000"))).status).toBe(404);
    expect((await failure(cancel("not-a-uuid"))).status).toBe(400);
  });

  it("orders active reminders by scheduledAt ascending", async () => {
    await createReminder(reminderBody({}, 300));
    await createReminder(reminderBody({}, 100));
    const active = await listReminders("active");
    const times = active.data.items.map((item) => item.scheduledAt);
    expect(times).toEqual([...times].sort());
  });
});
