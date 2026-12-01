/** Swiss PMG referral fee. One unit is $200; two to four are $250 each; five or more are $300 each. */
export function referralFee(units: number | null | undefined): number {
  if (units == null || !Number.isFinite(units) || units <= 0) return 0;
  const count = Math.floor(units);
  if (count === 1) return 200;
  if (count <= 4) return 250 * count;
  return 300 * count;
}

export function feeAmount(estimate: number | null | undefined, units: number | null | undefined): number {
  if (typeof estimate === "number" && Number.isFinite(estimate)) return estimate;
  return referralFee(units);
}
