/*
 * Testi okrasnih orbit: preverimo fizikalno smiselnost (polmer, najvecja sirina, mirovanje
 * geostacionarnih satelitov) in da je razporeditev ob istem semenu vedno enaka.
 */
import { describe, expect, it } from "vitest";
import { vec3ToLatLon, visualRadius } from "@/lib/geo";
import {
  createDummyConstellation,
  createRandom,
  orbitalPeriodSeconds,
  visualPeriodSeconds,
  writeOrbitPosition,
  type DummyOrbit,
} from "./orbits";

function positionAt(orbit: DummyOrbit, time: number): [number, number, number] {
  const buffer = new Float32Array(3);
  writeOrbitPosition(orbit, time, buffer, 0);
  return [buffer[0] ?? 0, buffer[1] ?? 0, buffer[2] ?? 0];
}

describe("orbits", () => {
  const orbits = createDummyConstellation();

  it("creates a few hundred satellites in every orbit class", () => {
    expect(orbits.length).toBeGreaterThan(300);
    expect(orbits.length).toBeLessThan(500);
    expect(orbits.some((orbit) => orbit.orbitClass === "leo")).toBe(true);
    expect(orbits.some((orbit) => orbit.orbitClass === "meo")).toBe(true);
    expect(orbits.some((orbit) => orbit.orbitClass === "geo")).toBe(true);
  });

  it("is deterministic for the same seed and different for another seed", () => {
    expect(createDummyConstellation(7)).toEqual(createDummyConstellation(7));
    expect(createDummyConstellation(7)).not.toEqual(createDummyConstellation(8));
    const first = createRandom(42);
    const second = createRandom(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("keeps every satellite on its visual radius", () => {
    for (const orbit of orbits) {
      for (const time of [0, 13.7, 250]) {
        const [x, y, z] = positionAt(orbit, time);
        // Float32Array ima ~7 mest natancnosti, zato primerjamo na 5 decimalk.
        expect(Math.hypot(x, y, z)).toBeCloseTo(visualRadius(orbit.altitudeKm), 5);
      }
    }
  });

  it("never goes further from the equator than the inclination allows", () => {
    for (const orbit of orbits) {
      // Retrogradna orbita z nagibom 97.6 deg doseze najvec 180 - 97.6 = 82.4 deg sirine.
      const maxLatitude = orbit.inclinationDeg > 90 ? 180 - orbit.inclinationDeg : orbit.inclinationDeg;
      for (let time = 0; time < 300; time += 7) {
        const { latitude } = vec3ToLatLon(positionAt(orbit, time));
        expect(Math.abs(latitude)).toBeLessThanOrEqual(maxLatitude + 1e-3);
      }
    }
  });

  it("reaches the inclination as its highest latitude", () => {
    const polar = orbits.find((orbit) => orbit.inclinationDeg === 87);
    expect(polar).toBeDefined();
    let highest = 0;
    for (let time = 0; time < visualPeriodSeconds(polar!.altitudeKm); time += 0.25) {
      highest = Math.max(highest, Math.abs(vec3ToLatLon(positionAt(polar!, time)).latitude));
    }
    expect(highest).toBeGreaterThan(86.5);
  });

  it("keeps geostationary satellites fixed above the same point on Earth", () => {
    const geo = orbits.filter((orbit) => orbit.orbitClass === "geo");
    expect(geo.length).toBeGreaterThan(0);
    for (const orbit of geo) {
      const start = vec3ToLatLon(positionAt(orbit, 0));
      const later = vec3ToLatLon(positionAt(orbit, 600));
      expect(start.latitude).toBeCloseTo(0, 5);
      expect(later.longitude).toBeCloseTo(start.longitude, 1);
    }
  });

  it("matches Kepler's third law and speeds LEO up to a visible 1.5 to 3 minute orbit", () => {
    // ISS (~420 km) obkrozi Zemljo v ~92,8 minutah.
    expect(orbitalPeriodSeconds(420) / 60).toBeCloseTo(92.8, 0);
    // Geostacionarna orbita traja en zvezdni dan (23 h 56 min).
    // Toleranca 30 s: visina 35 786 km je zaokrozena, zvezdni dan pa ima 86 164 s.
    expect(Math.abs(orbitalPeriodSeconds(35_786) - 86_164)).toBeLessThan(30);
    for (const orbit of orbits.filter((item) => item.orbitClass === "leo")) {
      const seconds = visualPeriodSeconds(orbit.altitudeKm);
      expect(seconds).toBeGreaterThanOrEqual(90);
      expect(seconds).toBeLessThanOrEqual(180);
    }
  });

  it("moves prograde orbits eastwards", () => {
    const prograde = orbits.find((orbit) => orbit.inclinationDeg === 53);
    expect(prograde).toBeDefined();
    // Ob prehodu ekvatorja proti severu (faza 0) se dolzina pri prograde orbiti veca.
    const atNode: DummyOrbit = { ...prograde!, phaseDeg: 0, nodeLongitudeDeg: 0 };
    const start = vec3ToLatLon(positionAt(atNode, 0));
    const later = vec3ToLatLon(positionAt(atNode, 1));
    expect(later.longitude).toBeGreaterThan(start.longitude);
    expect(later.latitude).toBeGreaterThan(start.latitude);
  });
});
