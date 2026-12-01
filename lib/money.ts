import type { ValueKind } from "./types";

export function formatMoney(value: number, kind: ValueKind): string {
  const sign = value < 0 ? "-" : "";
  const amount = Math.abs(value);
  if (kind === "fee" || amount < 10_000) {
    return (
      sign +
      amount.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      })
    );
  }
  if (amount >= 1_000_000) {
    return `${sign}$${(amount / 1_000_000).toFixed(2)}M`;
  }
  return `${sign}$${Math.round(amount / 1000)}k`;
}

export function sumNumbers(values: Array<number | null | undefined>): number {
  return values.reduce<number>((total, value) => (typeof value === "number" ? total + value : total), 0);
}
