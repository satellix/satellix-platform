import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { notificationApi, satelliteApi, unwrap } from "./client";
import { ApiError } from "./problem";
import type { components } from "./generated/satellite";
import { server } from "@/mocks/server";
import { useRateLimit } from "@/state/rateLimit";
import { countRecentLiveRequests, useRequestLog } from "@/state/requestLog";
import { useSettings } from "@/state/settings";

type SatellitesPage = components["schemas"]["SatellitesPage"];

/** Klic, pri katerem pricakujemo napako; vrne ujeti ApiError. */
async function expectApiError(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the call to fail.");
}

describe("API client", () => {
  it("returns data together with the status code, duration and source", async () => {
    const result = await unwrap<SatellitesPage>(
      satelliteApi.GET("/satellites", { params: { query: { limit: 5 } } }),
    );

    expect(result.data.items).toHaveLength(5);
    expect(result.data.limit).toBe(5);
    expect(result.meta.status).toBe(200);
    expect(result.meta.source).toBe("mock");
    expect(result.meta.url).toBe("/api/satellite/satellites?limit=5");
    expect(result.meta.headers["cache-control"]).toBe("public, max-age=60");
  });

  it("records every request in the request log", async () => {
    await unwrap(satelliteApi.GET("/satellites/{noradId}", { params: { path: { noradId: 25544 } } }));

    const [entry] = useRequestLog.getState().entries;
    expect(entry).toMatchObject({
      api: "satellite",
      method: "GET",
      url: "/api/satellite/satellites/25544",
      state: "done",
      status: 200,
      source: "mock",
    });
  });

  it("turns a Problem Details body into an ApiError with field errors", async () => {
    const error = await expectApiError(
      unwrap(satelliteApi.GET("/satellites", { params: { query: { limit: 500 } } })),
    );

    expect(error.kind).toBe("problem");
    expect(error.status).toBe(400);
    expect(error.title).toBe("Bad Request");
    expect(error.fieldErrors).toEqual([
      { pointer: "#/query/limit", detail: "must be less than or equal to 100" },
    ]);
  });

  it("reports 404 for a satellite that is not in the catalog", async () => {
    const error = await expectApiError(
      unwrap(satelliteApi.GET("/satellites/{noradId}", { params: { path: { noradId: 999999 } } })),
    );

    expect(error.status).toBe(404);
    expect(error.detail).toBe("Satellite with norad id 999999 not found");
  });

  it("handles an error status without a body (401 or 501 from the real notification service)", async () => {
    server.use(
      http.get("*/api/notification/reminders", () => new HttpResponse(null, { status: 501 })),
    );

    const error = await expectApiError(unwrap(notificationApi.GET("/reminders")));

    expect(error.kind).toBe("http");
    expect(error.status).toBe(501);
    expect(error.title).toBe("Not Implemented");
    expect(error.detail).toBeNull();
    // Odgovor ni iz mocka z glavo X-Satellix-Mock, zato velja za pravega.
    expect(error.meta.source).toBe("live");
  });

  it("reports a network failure as an error without a status code", async () => {
    server.use(http.get("*/api/satellite/satellites", () => HttpResponse.error()));

    const error = await expectApiError(unwrap(satelliteApi.GET("/satellites")));

    expect(error.kind).toBe("network");
    expect(error.status).toBeNull();
    expect(useRequestLog.getState().entries[0]?.state).toBe("network-error");
  });

  it("marks a response built by the dev proxy so it is not mistaken for the service's own 502", async () => {
    server.use(
      http.get("*/api/satellite/satellites", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Bad Gateway", status: 502, detail: "The dev proxy could not reach the satellite service." },
          { status: 502, headers: { "X-Satellix-Proxy": "unreachable" } },
        ),
      ),
    );

    const error = await expectApiError(unwrap(satelliteApi.GET("/satellites")));

    expect(error.kind).toBe("proxy");
    expect(error.title).toBe("Backend unreachable");
    expect(error.meta.source).toBe("proxy");
  });

  it("reads Retry-After on 429 and blocks further requests until then", async () => {
    useSettings.getState().setForcedStatus(429);

    const error = await expectApiError(unwrap(satelliteApi.GET("/satellites")));

    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(20);
    expect(useRateLimit.getState().blockedUntil).toBe(error.retryAt);
    // Izsiljena koda velja samo za en zahtevek.
    expect(useSettings.getState().forcedStatus).toBeNull();
  });

  it("answers 429 after 20 requests in one minute, like IPRateLimitFilter", async () => {
    for (let index = 0; index < 20; index++) {
      await unwrap(satelliteApi.GET("/satellites/{noradId}", { params: { path: { noradId: 25544 } } }));
    }

    const error = await expectApiError(
      unwrap(satelliteApi.GET("/satellites/{noradId}", { params: { path: { noradId: 25544 } } })),
    );

    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("sends the bearer token only when the user is signed in", async () => {
    useSettings.getState().setDemoIdentity("signed-out");
    const signedOut = await expectApiError(unwrap(notificationApi.GET("/reminders")));
    expect(signedOut.status).toBe(401);
    expect(signedOut.meta.headers["www-authenticate"]).toBe("Bearer");

    useSettings.getState().setDemoIdentity("verified");
    const signedIn = await unwrap(notificationApi.GET("/reminders"));
    expect(signedIn.meta.status).toBe(200);
  });

  it("does not count mock responses against the live rate limit estimate", async () => {
    await unwrap(satelliteApi.GET("/satellites"));
    expect(countRecentLiveRequests(useRequestLog.getState().entries)).toBe(0);
  });
});
