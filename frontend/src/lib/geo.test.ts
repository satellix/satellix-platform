import { describe, expect, it } from "vitest";
import {
  angularDistanceDeg,
  buildTrack,
  elapsedSince,
  isStationary,
  latLonToVec3,
  sampleTrack,
  slerp,
  sunDirection,
  vec3ToLatLon,
  visualAltitude,
  visualRadius,
  wrapLongitude,
  type PositionsLike,
} from "./geo";
import { findInCatalog } from "@/mocks/fixtures";
import { simulatePositions } from "@/mocks/simulation";

describe("latLonToVec3 / vec3ToLatLon", () => {
  it("puts the north pole on +Y, longitude 0 on +X and east towards -Z", () => {
    const pole = latLonToVec3(90, 0);
    expect(pole[1]).toBeCloseTo(1);

    const greenwich = latLonToVec3(0, 0);
    expect(greenwich[0]).toBeCloseTo(1);
    expect(greenwich[2]).toBeCloseTo(0);

    // Ta predznak se mora ujemati s teksturo na SphereGeometry, sicer bi bil zemljevid zrcaljen.
    const east = latLonToVec3(0, 90);
    expect(east[0]).toBeCloseTo(0);
    expect(east[2]).toBeCloseTo(-1);
  });

  it("round-trips coordinates, including Ljubljana and points near the antimeridian", () => {
    const samples = [
      { latitude: 46.0569, longitude: 14.5058 },
      { latitude: -33.86, longitude: 151.2 },
      { latitude: 10, longitude: 179.5 },
      { latitude: -45, longitude: -179.5 },
    ];
    for (const sample of samples) {
      const result = vec3ToLatLon(latLonToVec3(sample.latitude, sample.longitude, 2.5));
      expect(result.latitude).toBeCloseTo(sample.latitude, 6);
      expect(result.longitude).toBeCloseTo(sample.longitude, 6);
    }
  });

  it("scales the point by the given radius", () => {
    const point = latLonToVec3(30, 60, 3);
    expect(Math.hypot(...point)).toBeCloseTo(3);
  });
});

describe("slerp", () => {
  it("returns the end points at t = 0 and t = 1 and the midpoint in between", () => {
    const a = latLonToVec3(0, 0);
    const b = latLonToVec3(0, 90);
    expect(vec3ToLatLon(slerp(a, b, 0)).longitude).toBeCloseTo(0);
    expect(vec3ToLatLon(slerp(a, b, 1)).longitude).toBeCloseTo(90);
    expect(vec3ToLatLon(slerp(a, b, 0.5)).longitude).toBeCloseTo(45);
  });

  it("crosses the ±180° meridian the short way instead of jumping through 0°", () => {
    const a = latLonToVec3(0, 179);
    const b = latLonToVec3(0, -179);
    const middle = vec3ToLatLon(slerp(a, b, 0.5));
    // Povprecje dolzin bi dalo 0°; pravilna sredina je na 180° (oziroma -180°).
    expect(Math.abs(middle.longitude)).toBeCloseTo(180, 4);
  });

  it("does not divide by zero when both points coincide", () => {
    const a = latLonToVec3(12, 34);
    const result = slerp(a, a, 0.5);
    expect(result.every((value) => Number.isFinite(value))).toBe(true);
    expect(angularDistanceDeg(a, result)).toBeCloseTo(0);
  });
});

describe("visual altitude scale", () => {
  it("keeps the order of orbits while compressing the distances", () => {
    const iss = visualAltitude(415);
    const gps = visualAltitude(20_200);
    const geo = visualAltitude(35_786);
    expect(iss).toBeGreaterThan(0.05);
    expect(iss).toBeLessThan(gps);
    expect(gps).toBeLessThan(geo);
    expect(geo).toBeCloseTo(0.9);
    expect(visualRadius(35_786)).toBeCloseTo(1.9);
  });

  it("never puts a satellite on or below the surface", () => {
    expect(visualAltitude(0)).toBeGreaterThanOrEqual(0.05);
    expect(visualAltitude(-100)).toBeGreaterThanOrEqual(0.05);
  });
});

/** Sled po ekvatorju: trenutna tocka na 0° in nato vsakih 10 s en korak proti vzhodu. */
function equatorTrack(points: number, stepDeg: number, startLongitude = 0): PositionsLike {
  return {
    currentPosition: {
      timestamp: "2026-12-23T12:00:00Z",
      latitude: 0,
      longitude: startLongitude,
      altitudeKm: 415,
    },
    trajectory: Array.from({ length: points - 1 }, (_, index) => ({
      latitude: 0,
      longitude: wrapLongitude(startLongitude + (index + 1) * stepDeg),
    })),
  };
}

describe("buildTrack", () => {
  it("prepends the current position and lasts 290 s for a full response", () => {
    const track = buildTrack(equatorTrack(30, 0.6));
    expect(track.points).toHaveLength(30);
    expect(track.coordinates[0]).toEqual({ latitude: 0, longitude: 0 });
    expect(track.durationSeconds).toBe(290);
    expect(track.extentDeg).toBeCloseTo(29 * 0.6, 4);
    expect(track.altitudeKm).toBe(415);
  });

  it("handles a response without future points", () => {
    const track = buildTrack(equatorTrack(1, 0));
    expect(track.points).toHaveLength(1);
    expect(track.durationSeconds).toBe(0);
    expect(sampleTrack(track, 50).finished).toBe(true);
  });
});

describe("sampleTrack", () => {
  const track = buildTrack(equatorTrack(30, 1));

  it("starts at the current position", () => {
    const sample = sampleTrack(track, 0);
    expect(sample.longitude).toBeCloseTo(0);
    expect(sample.progress).toBe(0);
    expect(sample.finished).toBe(false);
  });

  it("interpolates between the 10-second points", () => {
    // Po 15 s je satelit na polovici med drugo (1°) in tretjo (2°) tocko.
    expect(sampleTrack(track, 15).longitude).toBeCloseTo(1.5);
    expect(sampleTrack(track, 145).progress).toBeCloseTo(0.5);
  });

  it("stops at the last point when the track is over", () => {
    const sample = sampleTrack(track, 1000);
    expect(sample.longitude).toBeCloseTo(29);
    expect(sample.progress).toBe(1);
    expect(sample.finished).toBe(true);
  });

  it("moves smoothly across the antimeridian", () => {
    const crossing = buildTrack(equatorTrack(30, 1, 170));
    // Tocka 10 je na 180°, tocka 11 na -179°; vmes ne sme biti skoka.
    const before = sampleTrack(crossing, 95).longitude;
    const after = sampleTrack(crossing, 105).longitude;
    expect(before).toBeCloseTo(179.5);
    expect(after).toBeCloseTo(-179.5);
  });
});

describe("isStationary", () => {
  it("is true for a geostationary satellite whose track barely moves", () => {
    const goes = findInCatalog(41866);
    expect(goes).toBeDefined();
    const track = buildTrack(simulatePositions(goes!, Date.UTC(2026, 11, 23, 12)));
    expect(track.extentDeg).toBeLessThan(0.5);
    expect(isStationary(track)).toBe(true);
    // Tudi pri skoraj nicelni sledi mora biti vzorcenje koncno (brez NaN).
    const sample = sampleTrack(track, 100);
    expect(Number.isFinite(sample.latitude)).toBe(true);
    expect(Number.isFinite(sample.longitude)).toBe(true);
  });

  it("is false for the ISS, which covers roughly 18° in 290 s", () => {
    const iss = findInCatalog(25544);
    const track = buildTrack(simulatePositions(iss!, Date.UTC(2026, 11, 23, 12)));
    expect(track.extentDeg).toBeGreaterThan(15);
    expect(track.extentDeg).toBeLessThan(22);
    expect(isStationary(track)).toBe(false);
  });
});

describe("elapsedSince", () => {
  it("returns seconds since the response and never a negative value", () => {
    expect(elapsedSince(1_000, 6_000)).toBe(5);
    expect(elapsedSince(6_000, 1_000)).toBe(0);
  });
});

describe("sunDirection", () => {
  it("is over the Greenwich meridian at 12:00 UTC and over the date line at midnight", () => {
    const noon = vec3ToLatLon(sunDirection(new Date("2026-03-20T12:00:00Z")));
    expect(noon.longitude).toBeCloseTo(0, 0);
    const midnight = vec3ToLatLon(sunDirection(new Date("2026-03-20T00:00:00Z")));
    expect(Math.abs(midnight.longitude)).toBeCloseTo(180, 0);
  });

  it("is north of the equator in June and south in December", () => {
    const june = vec3ToLatLon(sunDirection(new Date("2026-06-21T12:00:00Z")));
    const december = vec3ToLatLon(sunDirection(new Date("2026-12-21T12:00:00Z")));
    expect(june.latitude).toBeCloseTo(23.44, 0);
    expect(december.latitude).toBeCloseTo(-23.44, 0);
  });
});

describe("wrapLongitude", () => {
  it("keeps longitudes within [-180, 180)", () => {
    expect(wrapLongitude(190)).toBe(-170);
    expect(wrapLongitude(-190)).toBe(170);
    expect(wrapLongitude(45)).toBe(45);
  });
});
