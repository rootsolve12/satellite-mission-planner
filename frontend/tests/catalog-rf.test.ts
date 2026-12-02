import { describe, expect, it } from "vitest";
import { parseTLE, tleAgeDays, tleEpoch } from "../src/catalog";
import { copyInitial } from "../src/engine";
import { dopplerEstimate, linkBudget, rfDefaults, slantRangeKm } from "../src/rf";

const s = copyInitial().satellites[0];
describe("catalog integration", () => {
  it("parses classic TLE with checksum and epoch", () => {
    const value = parseTLE(5, "VANGUARD 1\n" + s.line1 + "\n" + s.line2,
      "2026-12-03T00:00:00Z");
    expect(value.name).toBe("VANGUARD 1");
    expect(value.noradId).toBe(5);
    expect(tleEpoch(value.line1).getUTCFullYear()).toBe(2000);
    expect(tleAgeDays(s, Date.parse("2000-07-01T00:00:00Z"))).toBeGreaterThan(1);
  });
  it("rejects malformed TLE, mismatched id and corrupted checksums", () => {
    expect(() => parseTLE(6, s.line1 + "\n" + s.line2, "")).toThrow();
    expect(() => parseTLE(5, "invalid", "")).toThrow();
    expect(() => parseTLE(5, s.line1.slice(0, -1) + "0\n" + s.line2, "")).toThrow();
  });
});
describe("RF feasibility estimates", () => {
  it("increases free-space loss by 6.02 dB as distance doubles", () => {
    const a = linkBudget(1000, rfDefaults);
    const b = linkBudget(2000, rfDefaults);
    expect(b.freeSpaceLossDb - a.freeSpaceLossDb).toBeCloseTo(6.0206, 3);
    expect(b.marginDb).toBeLessThan(a.marginDb);
  });
  it("calculates orbital geometry using the same ground station coordinates", () => {
    const r = slantRangeKm(s, copyInitial().stations[0],
      Date.parse("2000-06-28T01:00:00Z"));
    expect(r).toBeGreaterThan(0);
    expect(Number.isFinite(r)).toBe(true);
  });
  it("derives finite, signed Doppler shift from line-of-sight velocity", () => {
    const { rangeRateKmS, dopplerHz } = dopplerEstimate(s, copyInitial().stations[0],
      Date.parse("2000-06-28T01:00:00Z"), 437);
    expect(Number.isFinite(rangeRateKmS)).toBe(true);
    expect(dopplerHz).toBeCloseTo(-437e6 * rangeRateKmS / 299792.458, 4);
  });
  it("rejects invalid frequency or losses", () => {
    expect(() => linkBudget(1000, { ...rfDefaults, frequencyMHz: 0 })).toThrow();
    expect(() => linkBudget(1000, { ...rfDefaults, lossesDb: -1 })).toThrow();
  });
});
