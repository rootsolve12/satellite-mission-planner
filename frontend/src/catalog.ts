import { browserDemo, type Satellite } from "./engine";

export type CatalogEntry = {
  noradId: number;
  name: string;
  line1: string;
  line2: string;
  epoch: string;
  source: string;
  fetchedAt: string;
};

const KEY = "orbit-catalog-cache-v1";
const TWO_HOURS = 2 * 60 * 60 * 1000;

export function parseTLE(noradId: number, data: string, fetchedAt: string): CatalogEntry {
  const lines = data.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.length !== 2 && lines.length !== 3)
    throw Error("CelesTrak did not return one complete TLE.");
  const [line1, line2] = lines.slice(-2);
  if (line1.length !== 69 || line2.length !== 69 ||
      line1.slice(2, 7) !== line2.slice(2, 7) ||
      Number(line1.slice(2, 7)) !== noradId)
    throw Error("Catalog data does not match the requested NORAD ID.");
  const checksum = (line: string) =>
    [...line.slice(0, 68)].reduce((sum, c) =>
      sum + (/\d/.test(c) ? Number(c) : c === "-" ? 1 : 0), 0) % 10;
  if (!line1.startsWith("1 ") || !line2.startsWith("2 ") ||
      checksum(line1) !== Number(line1[68]) ||
      checksum(line2) !== Number(line2[68]))
    throw Error("Catalog TLE checksum is invalid.");
  return {
    noradId, name: lines.length === 3 ? lines[0].replace(/^0 /, "") : "NORAD " + noradId,
    line1, line2, epoch: tleEpoch(line1).toISOString(),
    source: "CelesTrak GP", fetchedAt,
  };
}
export function tleEpoch(line1: string): Date {
  const yy = Number(line1.slice(18, 20));
  const day = Number(line1.slice(20, 32));
  const year = yy < 57 ? 2000 + yy : 1900 + yy;
  return new Date(Date.UTC(year, 0, 1) + (day - 1) * 86400000);
}
export function tleAgeDays(satellite: Pick<Satellite, "line1">, at: number): number {
  return (at - tleEpoch(satellite.line1).getTime()) / 86400000;
}

export async function catalogLookup(noradId: number): Promise<CatalogEntry> {
  if (!Number.isInteger(noradId) || noradId < 1 || noradId > 99999)
    throw Error("Enter a five-digit-or-smaller NORAD catalogue number (1–99999).");
  if (!browserDemo) {
    const r = await fetch("/api/catalog?noradId=" + noradId);
    if (!r.ok) throw Error("Catalog service unavailable (HTTP " + r.status + ").");
    return r.json() as Promise<CatalogEntry>;
  }
  let stored: Record<string, CatalogEntry> = {};
  try { stored = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { /* invalid cache */ }
  const cached = stored[noradId];
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < TWO_HOURS) return cached;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url = "https://celestrak.org/NORAD/elements/gp.php?CATNR=" + noradId + "&FORMAT=TLE";
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) throw Error("CelesTrak returned HTTP " + r.status);
    const entry = parseTLE(noradId, await r.text(), new Date().toISOString());
    try { localStorage.setItem(KEY, JSON.stringify({ ...stored, [noradId]: entry })); }
    catch { /* storage is optional */ }
    return entry;
  } catch (error) {
    throw Error("Catalog lookup unavailable: " +
      (error instanceof Error ? error.message : "network error") +
      ". If this browser blocks cross-origin requests, use the Java edition.");
  } finally {
    clearTimeout(timeout);
  }
}
