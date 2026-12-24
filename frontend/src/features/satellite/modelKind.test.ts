import { describe, expect, it } from "vitest";
import { pickModel } from "./modelKind";

describe("pickModel", () => {
  it("recognises the space stations and Hubble by NORAD ID", () => {
    expect(pickModel(25544, null)).toBe("iss");
    expect(pickModel(48274, null)).toBe("tiangong");
    expect(pickModel(20580, null)).toBe("hubble");
  });

  it("recognises them by name when the NORAD ID is not known", () => {
    expect(pickModel(1, "ISS (ZARYA)")).toBe("iss");
    expect(pickModel(1, "CSS (TIANHE)")).toBe("tiangong");
    expect(pickModel(1, "HST")).toBe("hubble");
  });

  it("does not match short codes inside other words", () => {
    // "MISSION" vsebuje "ISS", a ni ISS.
    expect(pickModel(30_001, "MISSION X")).toMatch(/^generic-/);
  });

  it("maps constellations and families", () => {
    expect(pickModel(44713, "STARLINK-1007")).toBe("starlink");
    expect(pickModel(44057, "ONEWEB-0012")).toBe("oneweb");
    expect(pickModel(24876, "GPS BIIR-2  (PRN 13)")).toBe("navigation");
    expect(pickModel(37846, "GSAT0101 (GALILEO-PFM)")).toBe("navigation");
    expect(pickModel(41866, "GOES 16")).toBe("geo-comsat");
    expect(pickModel(40732, "METEOSAT-11 (MSG-4)")).toBe("geo-comsat");
    expect(pickModel(25338, "NOAA 15")).toBe("earth-observation");
    expect(pickModel(39634, "SENTINEL-1A")).toBe("earth-observation");
    expect(pickModel(41917, "IRIDIUM 106")).toBe("iridium");
    expect(pickModel(46280, "TRISAT")).toBe("cubesat");
    expect(pickModel(46277, "NEMO-HD")).toBe("cubesat");
  });

  it("chooses a generic model deterministically from the NORAD ID", () => {
    const first = pickModel(58001, "OBJECT A");
    expect(first).toMatch(/^generic-/);
    expect(pickModel(58001, "OBJECT A")).toBe(first);
    // Zaporedni ID-ji dobijo razlicne modele, da vsi neznani sateliti niso enaki.
    const kinds = new Set([pickModel(60000, "X"), pickModel(60001, "X"), pickModel(60002, "X")]);
    expect(kinds.size).toBe(3);
  });

  it("falls back to a generic model without a NORAD ID or name", () => {
    expect(pickModel(null, null)).toBe("generic-a");
  });
});
