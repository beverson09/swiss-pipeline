import { isTerminalStage } from "./phases";
import type { Aging } from "./types";

const DAY_MS = 86_400_000;

export function daysSince(iso: string, now: number): number {
  const edited = Date.parse(iso);
  if (Number.isNaN(edited)) return 0;
  return Math.max(0, Math.floor((now - edited) / DAY_MS));
}

/** Amber after 7 days, red after 21. Terminal stages stay quiet. */
export function agingFor(days: number, stage: string): Aging {
  if (isTerminalStage(stage)) return "terminal";
  if (days > 21) return "red";
  if (days > 7) return "amber";
  return "fresh";
}
