import * as orbit from "satellite.js";
import type { Satellite, Station } from "./engine";

export type RfInputs = {
  frequencyMHz: number;
  txPowerDbm: number;
  txGainDbi: number;
  rxGainDbi: number;
  lossesDb: number;
  receiverThresholdDbm: number;
};
export const rfDefaults: RfInputs = {
  frequencyMHz: 437, txPowerDbm: 30, txGainDbi: 3,
  rxGainDbi: 18, lossesDb: 3, receiverThresholdDbm: -120,
};
export function slantRangeKm(s: Satellite, st: Station, ms: number): number {
  const r = orbit.propagate(orbit.twoline2satrec(s.line1, s.line2), new Date(ms));
  if (!r || !r.position) throw Error("Cannot calculate slant range from this TLE.");
  const look = orbit.ecfToLookAngles(
    { latitude: st.latitude * Math.PI / 180,
      longitude: st.longitude * Math.PI / 180,
      height: st.altitude / 1000 },
    orbit.eciToEcf(r.position, orbit.gstime(new Date(ms))),
  );
  return look.rangeSat;
}
/** Numerical line-of-sight range rate and first-order classical Doppler estimate.
 * Positive radial velocity means receding spacecraft and negative Doppler.
 */
export function dopplerEstimate(s: Satellite, st: Station, ms: number, frequencyMHz: number) {
  if (!Number.isFinite(frequencyMHz) || frequencyMHz <= 0)
    throw Error("Choose a positive RF frequency.");
  const rangeRateKmS =
    (slantRangeKm(s, st, ms + 1000) - slantRangeKm(s, st, ms - 1000)) / 2;
  const dopplerHz = -frequencyMHz * 1_000_000 * rangeRateKmS / 299_792.458;
  return { rangeRateKmS, dopplerHz };
}
export function linkBudget(rangeKm: number, p: RfInputs) {
  const values = [rangeKm, p.frequencyMHz, p.txPowerDbm,
    p.txGainDbi, p.rxGainDbi, p.lossesDb, p.receiverThresholdDbm];
  if (!values.every(Number.isFinite) || rangeKm <= 0 ||
      p.frequencyMHz <= 0 || p.lossesDb < 0)
    throw Error("RF inputs require finite values, positive range/frequency and nonnegative losses.");
  const freeSpaceLossDb = 32.44 +
    20 * Math.log10(rangeKm) + 20 * Math.log10(p.frequencyMHz);
  const receivedPowerDbm = p.txPowerDbm + p.txGainDbi +
    p.rxGainDbi - p.lossesDb - freeSpaceLossDb;
  return {
    freeSpaceLossDb,
    receivedPowerDbm,
    marginDb: receivedPowerDbm - p.receiverThresholdDbm,
  };
}
