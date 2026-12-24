import { describe, expect, it } from "vitest";
import {
  ApiError,
  errorFromResponse,
  fieldErrorFor,
  parseProblem,
  parseRetryAfter,
  reasonPhrase,
  type ResponseMeta,
} from "./problem";

function meta(overrides: Partial<ResponseMeta>): ResponseMeta {
  return {
    api: "satellite",
    method: "GET",
    url: "/api/satellite/satellites",
    status: 400,
    statusText: "Bad Request",
    durationMs: 12,
    source: "live",
    receivedAt: 1_000_000,
    headers: {},
    bodyText: null,
    ...overrides,
  };
}

describe("parseRetryAfter", () => {
  it("reads a number of seconds", () => {
    expect(parseRetryAfter("42")).toBe(42);
    expect(parseRetryAfter(" 0 ")).toBe(0);
  });

  it("reads an HTTP date relative to now", () => {
    const now = Date.parse("2026-12-23T12:00:00Z");
    expect(parseRetryAfter("Wed, 23 Dec 2026 12:00:30 GMT", now)).toBe(30);
    // Datum v preteklosti pomeni, da lahko poskusimo takoj.
    expect(parseRetryAfter("Wed, 23 Dec 2026 11:00:00 GMT", now)).toBe(0);
  });

  it("returns null when the header is missing or unreadable", () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter(undefined)).toBeNull();
    expect(parseRetryAfter("")).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});

describe("parseProblem", () => {
  it("parses a Problem Details body with field errors", () => {
    const problem = parseProblem(
      JSON.stringify({
        type: "about:blank",
        title: "Bad Request",
        status: 400,
        detail: "One or more request parameters are invalid",
        errors: [{ pointer: "#/query/latitude", detail: "must be less than or equal to 90" }],
      }),
    );
    expect(problem?.title).toBe("Bad Request");
    expect(problem?.errors).toEqual([
      { pointer: "#/query/latitude", detail: "must be less than or equal to 90" },
    ]);
  });

  it("ignores malformed entries in errors", () => {
    const problem = parseProblem(JSON.stringify({ title: "Bad Request", status: 400, errors: [{ pointer: 1 }, "x"] }));
    expect(problem?.errors).toEqual([]);
  });

  it("returns null for an empty body, plain text or unrelated JSON", () => {
    expect(parseProblem(null)).toBeNull();
    expect(parseProblem("")).toBeNull();
    expect(parseProblem("<html>Bad Gateway</html>")).toBeNull();
    expect(parseProblem(JSON.stringify({ message: "nope" }))).toBeNull();
    expect(parseProblem(JSON.stringify([1, 2]))).toBeNull();
  });
});

describe("errorFromResponse", () => {
  it("builds a 'problem' error from Problem Details", () => {
    const error = errorFromResponse(
      meta({
        status: 404,
        bodyText: JSON.stringify({ title: "Not Found", status: 404, detail: "Satellite with norad id 1 not found" }),
      }),
    );
    expect(error.kind).toBe("problem");
    expect(error.status).toBe(404);
    expect(error.title).toBe("Not Found");
    expect(error.detail).toBe("Satellite with norad id 1 not found");
  });

  it("builds an 'http' error when the body is empty, using the standard reason phrase", () => {
    const unauthorized = errorFromResponse(meta({ api: "notification", status: 401, bodyText: null }));
    expect(unauthorized.kind).toBe("http");
    expect(unauthorized.title).toBe("Unauthorized");
    expect(unauthorized.detail).toBeNull();

    const notImplemented = errorFromResponse(meta({ api: "notification", status: 501, bodyText: null }));
    expect(notImplemented.title).toBe("Not Implemented");
  });

  it("builds a 'proxy' error when the dev proxy answered instead of the service", () => {
    const error = errorFromResponse(
      meta({
        status: 502,
        source: "proxy",
        bodyText: JSON.stringify({ title: "Bad Gateway", status: 502, detail: "The dev proxy could not reach the satellite service." }),
      }),
    );
    expect(error.kind).toBe("proxy");
    expect(error.title).toBe("Backend unreachable");
  });

  it("computes when a rate-limited request may be retried", () => {
    const error = errorFromResponse(
      meta({
        status: 429,
        headers: { "retry-after": "30" },
        bodyText: JSON.stringify({ title: "Too Many Requests", status: 429 }),
      }),
    );
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.retryAt).toBe(1_000_000 + 30_000);
  });

  it("has no retry time without a Retry-After header", () => {
    expect(errorFromResponse(meta({ status: 503 })).retryAt).toBeNull();
  });
});

describe("fieldErrorFor", () => {
  const error = new ApiError({
    kind: "problem",
    title: "Bad Request",
    detail: null,
    fieldErrors: [
      { pointer: "#/query/latitude", detail: "must be less than or equal to 90" },
      { pointer: "#/minutesBefore", detail: "Choose a shorter lead time." },
      { pointer: "#/path/noradId", detail: "must be greater than or equal to 1" },
    ],
    meta: meta({}),
  });

  it("matches pointers from both services by their last segment", () => {
    expect(fieldErrorFor(error, "latitude")).toBe("must be less than or equal to 90");
    expect(fieldErrorFor(error, "minutesBefore")).toBe("Choose a shorter lead time.");
    expect(fieldErrorFor(error, "noradId")).toBe("must be greater than or equal to 1");
  });

  it("returns null for other fields and for values that are not an ApiError", () => {
    expect(fieldErrorFor(error, "longitude")).toBeNull();
    expect(fieldErrorFor(new Error("x"), "latitude")).toBeNull();
    expect(fieldErrorFor(null, "latitude")).toBeNull();
  });
});

describe("reasonPhrase", () => {
  it("names the status codes used by both contracts", () => {
    expect(reasonPhrase(201)).toBe("Created");
    expect(reasonPhrase(422)).toBe("Unprocessable Content");
    expect(reasonPhrase(429)).toBe("Too Many Requests");
    expect(reasonPhrase(null)).toBe("No response");
  });
});
