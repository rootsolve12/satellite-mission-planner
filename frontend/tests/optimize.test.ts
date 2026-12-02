import { expect, it } from "vitest";
import { copyInitial, schedule, type Pass } from "../src/engine";
import { optimize } from "../src/optimize";

it("optimizes weighted communication airtime instead of just first priority", () => {
  const c = copyInitial();
  const make = (name: string, priority: number, aos: string, los: string): Pass => ({
    satellite: name, station: "Chennai", aos, los, priority,
    band: "UHF", antenna: 0, status: "CANDIDATE", reason: "",
    maxElevation: 45, riseAzimuth: 90, setAzimuth: 270,
  });
  const p = [
    make("A", 9, "2000-06-28T00:00:00Z", "2000-06-28T00:03:00Z"),
    make("B", 8, "2000-06-28T00:00:00Z", "2000-06-28T00:05:00Z"),
    make("C", 8, "2000-06-28T00:05:00Z", "2000-06-28T00:10:00Z"),
  ];
  const greedy = schedule(c, p);
  const optimized = optimize(c, p, schedule);
  const score = (xs: Pass[]) => xs.filter(p => p.antenna).reduce((s, p) =>
    s + p.priority * (Date.parse(p.los) - Date.parse(p.aos)), 0);
  expect(score(optimized)).toBeGreaterThan(score(greedy));
  expect(optimized.filter(p => p.antenna).map(p => p.satellite).sort())
    .toEqual(["B", "C"]);
});
