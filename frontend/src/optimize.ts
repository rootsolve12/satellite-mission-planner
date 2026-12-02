import type { Config, Pass } from "./engine";

const LIMIT = 18;
const overlaps = (a: Pass, b: Pass) =>
  Date.parse(a.aos) < Date.parse(b.los) && Date.parse(b.aos) < Date.parse(a.los);
const clash = (a: Pass, b: Pass) => overlaps(a, b) &&
  (a.station === b.station || a.satellite === b.satellite);
const weight = (p: Pass) =>
  p.priority * (Date.parse(p.los) - Date.parse(p.aos));
const assigned = (p: Pass, antenna: number, reason: string): Pass => ({
  ...p, antenna, reason, status: antenna ? "SCHEDULED" : "REJECTED",
});

/** Component-level exact weighted-airtime optimization. Larger components use
 * deterministic greedy allocation. It does not model antenna slew or link budgets. */
export function optimize(c: Config, candidates: Pass[], greedy: (c: Config, p: Pass[]) => Pass[]) {
  const accepted: Pass[] = [];
  const output = new Map<Pass, Pass>();
  for (const p of candidates) {
    const st = c.stations.find(s => s.name === p.station);
    if (!st) throw Error("Unknown station in candidate passes.");
    if (st.band.trim().toUpperCase() !== p.band.trim().toUpperCase())
      output.set(p, assigned(p, 0, "Incompatible frequency band"));
    else if (c.maintenance.some(m => m.station === p.station &&
      Date.parse(m.start) < Date.parse(p.los) && Date.parse(p.aos) < Date.parse(m.end)))
      output.set(p, assigned(p, 0, "Station maintenance"));
    else accepted.push(p);
  }
  const remaining = new Set(accepted);
  while (remaining.size) {
    const start = remaining.values().next().value as Pass;
    remaining.delete(start);
    const component: Pass[] = [];
    const queue = [start];
    while (queue.length) {
      const p = queue.pop()!;
      component.push(p);
      for (const q of [...remaining]) if (clash(p, q)) {
        remaining.delete(q); queue.push(q);
      }
    }
    if (component.length > LIMIT) {
      const scheduled = greedy(c, component);
      const byKey = new Map(scheduled.map(p => [
        [p.satellite, p.station, p.aos, p.los].join("|"), p]));
      component.forEach(p => output.set(p, byKey.get(
        [p.satellite, p.station, p.aos, p.los].join("|"))!));
      continue;
    }
    component.sort((a, b) => b.priority - a.priority ||
      a.aos.localeCompare(b.aos) || a.satellite.localeCompare(b.satellite));
    const current = new Array<number>(component.length).fill(0);
    let best = current.slice();
    let bestScore = -1;
    const possible = new Array<number>(component.length + 1).fill(0);
    for (let i = component.length - 1; i >= 0; i--)
      possible[i] = possible[i + 1] + weight(component[i]);
    function search(i: number, score: number) {
      if (score + possible[i] <= bestScore) return;
      if (i === component.length) {
        if (score > bestScore) { bestScore = score; best = current.slice(); }
        return;
      }
      const p = component[i], st = c.stations.find(s => s.name === p.station)!;
      const satelliteFree = component.slice(0, i).every((q, j) =>
        !current[j] || p.satellite !== q.satellite || !overlaps(p, q));
      if (satelliteFree) {
        for (let a = 1; a <= st.antennas; a++) {
          if (component.slice(0, i).every((q, j) =>
            current[j] !== a || p.station !== q.station || !overlaps(p, q))) {
            current[i] = a;
            search(i + 1, score + weight(p));
            current[i] = 0;
            break;
          }
        }
      }
      search(i + 1, score);
    }
    search(0, 0);
    component.forEach((p, i) => output.set(p, assigned(p, best[i],
      best[i] ? "Weighted airtime optimization" : "Resource conflict / optimization objective")));
  }
  return candidates.map(p => output.get(p)!).sort((a, b) => a.aos.localeCompare(b.aos));
}
