/*
 * Testi pomoznih funkcij prizora (brez WebGL-a): zgostitev sledi, zakritost za Zemljo,
 * oddaljenost kamere in branje lokacije opazovalca iz besedil obrazca.
 */
import { describe, expect, it } from "vitest";
import { angularDistanceDeg, latLonToVec3, vec3ToLatLon, visualRadius, type Vec3 } from "@/lib/geo";
import {
  densifyPath,
  easeInOutCubic,
  framingDistance,
  isHiddenByEarth,
  parseObserverLocation,
  scalePath,
  travelledSegments,
} from "./sceneMath";

describe("densifyPath", () => {
  it("inserts evenly spaced points and keeps the originals", () => {
    const points: Vec3[] = [latLonToVec3(0, 0), latLonToVec3(0, 10), latLonToVec3(0, 20)];
    const dense = densifyPath(points, 4);
    expect(dense).toHaveLength(1 + 2 * 4);
    // Izvirna tocka ostane na svojem mestu (do napake zaokrozevanja).
    expect(angularDistanceDeg(dense[4]!, points[1]!)).toBeLessThan(1e-6);
    expect(vec3ToLatLon(dense[1]!).longitude).toBeCloseTo(2.5, 6);
  });

  it("crosses the 180 degree meridian the short way", () => {
    const dense = densifyPath([latLonToVec3(10, 179), latLonToVec3(10, -179)], 2);
    const middle = vec3ToLatLon(dense[1]!);
    expect(Math.abs(middle.longitude)).toBeCloseTo(180, 3);
    expect(angularDistanceDeg(dense[0]!, dense[2]!)).toBeLessThan(2.1);
  });

  it("handles empty and single-point tracks", () => {
    expect(densifyPath([], 8)).toEqual([]);
    expect(densifyPath([[1, 0, 0]], 8)).toEqual([[1, 0, 0]]);
  });

  it("scales unit vectors to a radius", () => {
    expect(scalePath([[0, 1, 0]], 1.5)).toEqual([[0, 1.5, 0]]);
  });
});

describe("isHiddenByEarth", () => {
  const eye: Vec3 = [3, 0, 0];

  it("sees a satellite in front of the Earth", () => {
    expect(isHiddenByEarth(eye, [1.2, 0, 0])).toBe(false);
  });

  it("hides a satellite behind the Earth", () => {
    expect(isHiddenByEarth(eye, [-1.2, 0, 0])).toBe(true);
  });

  it("sees a satellite beside the Earth", () => {
    expect(isHiddenByEarth(eye, [0, 1.3, 0])).toBe(false);
  });
});

describe("framingDistance", () => {
  it("moves the camera further away for higher orbits", () => {
    const iss = framingDistance(visualRadius(420), 20);
    const gps = framingDistance(visualRadius(20_200), 2.4);
    const geo = framingDistance(visualRadius(35_786), 0);
    expect(iss).toBeLessThan(gps);
    expect(gps).toBeLessThan(geo);
    // Kamera mora biti vedno zunaj orbite satelita, sicer bi bil satelit za njo.
    expect(geo).toBeGreaterThan(visualRadius(35_786) + 0.5);
  });
});

describe("easeInOutCubic", () => {
  it("starts at 0, ends at 1 and is symmetric", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10);
    expect(easeInOutCubic(2)).toBe(1);
  });
});

describe("travelledSegments", () => {
  it("clamps to the available segments", () => {
    expect(travelledSegments(0, 100)).toBe(0);
    expect(travelledSegments(0.505, 100)).toBe(50);
    expect(travelledSegments(1, 100)).toBe(100);
    expect(travelledSegments(1.5, 100)).toBe(100);
  });
});

describe("parseObserverLocation", () => {
  it("accepts valid coordinates", () => {
    expect(parseObserverLocation("46.0569", " 14.5058 ")).toEqual({ latitude: 46.0569, longitude: 14.5058 });
  });

  it("rejects text the user may type with client checks off", () => {
    expect(parseObserverLocation("", "14")).toBeNull();
    expect(parseObserverLocation(" ", "14")).toBeNull();
    expect(parseObserverLocation("abc", "14")).toBeNull();
    expect(parseObserverLocation("91", "14")).toBeNull();
    expect(parseObserverLocation("46", "-181")).toBeNull();
  });
});
