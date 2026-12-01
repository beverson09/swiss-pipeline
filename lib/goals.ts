import { inPeriod, paceFraction } from "./calendar";
import { feeAmount } from "./fees";
import { isClosedWon, isFeePaid } from "./phases";
import type { RawDeal } from "./types";

export type GoalPeriod = "month" | "year";

export type GoalTargets = {
  closingsMonth: number;
  closingsYear: number;
  gciMonth: number;
  gciYear: number;
  pmFeesMonth: number;
  pmFeesYear: number;
};

export type PaceStatus = "on-track" | "behind" | "no-target";

export type GoalMetric = {
  actual: number;
  target: number;
  pace: number;
  status: PaceStatus;
};

export type GoalSnapshot = {
  period: GoalPeriod;
  closings: GoalMetric;
  gci: GoalMetric;
  pmFees: GoalMetric;
};

const DEFAULTS: GoalTargets = {
  closingsMonth: 2,
  closingsYear: 18,
  gciMonth: 8000,
  gciYear: 90000,
  pmFeesMonth: 1500,
  pmFeesYear: 18000,
};

const globalGoals = globalThis as typeof globalThis & { __srgGoals?: Partial<GoalTargets> };

export function targetsFromEnv(env: Record<string, string | undefined> = process.env): GoalTargets {
  return {
    closingsMonth: numberSetting(env, "GOAL_CLOSINGS_MONTH", DEFAULTS.closingsMonth),
    closingsYear: numberSetting(env, "GOAL_CLOSINGS_YEAR", DEFAULTS.closingsYear),
    gciMonth: numberSetting(env, "GOAL_GCI_MONTH", DEFAULTS.gciMonth),
    gciYear: numberSetting(env, "GOAL_GCI_YEAR", DEFAULTS.gciYear),
    pmFeesMonth: numberSetting(env, "GOAL_PM_FEES_MONTH", DEFAULTS.pmFeesMonth),
    pmFeesYear: numberSetting(env, "GOAL_PM_FEES_YEAR", DEFAULTS.pmFeesYear),
  };
}

export function getTargets(env: Record<string, string | undefined> = process.env): GoalTargets {
  return { ...targetsFromEnv(env), ...(globalGoals.__srgGoals ?? {}) };
}

export function setTargets(partial: Partial<GoalTargets>): GoalTargets {
  const next: Partial<GoalTargets> = { ...(globalGoals.__srgGoals ?? {}) };
  for (const key of Object.keys(DEFAULTS) as Array<keyof GoalTargets>) {
    const value = partial[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) next[key] = value;
  }
  globalGoals.__srgGoals = next;
  return getTargets();
}

export function resetTargets(): void {
  globalGoals.__srgGoals = undefined;
}

export function buildGoals(deals: RawDeal[], now = Date.now(), targets = getTargets()): Record<GoalPeriod, GoalSnapshot> {
  return {
    month: snapshot("month", deals, now, targets),
    year: snapshot("year", deals, now, targets),
  };
}

function snapshot(period: GoalPeriod, deals: RawDeal[], now: number, targets: GoalTargets): GoalSnapshot {
  const fraction = paceFraction(now, period);
  const closed = deals.filter((deal) => isClosedWon(deal.stage) && inPeriod(deal.bookedOn ?? deal.closingDate ?? deal.editedAt, now, period));
  const paid = deals.filter((deal) => isFeePaid(deal.stage) && inPeriod(deal.bookedOn ?? deal.editedAt, now, period));
  const closings = closed.length;
  const gci = closed.reduce((sum, deal) => sum + (deal.gci ?? 0), 0);
  const pmFees = paid.reduce((sum, deal) => sum + feeAmount(deal.value, deal.units), 0);
  const closingTarget = period === "month" ? targets.closingsMonth : targets.closingsYear;
  const gciTarget = period === "month" ? targets.gciMonth : targets.gciYear;
  const feeTarget = period === "month" ? targets.pmFeesMonth : targets.pmFeesYear;
  return {
    period,
    closings: metric(closings, closingTarget, fraction),
    gci: metric(gci, gciTarget, fraction),
    pmFees: metric(pmFees, feeTarget, fraction),
  };
}

function metric(actual: number, target: number, fraction: number): GoalMetric {
  const pace = Math.round(target * fraction * 100) / 100;
  return {
    actual,
    target,
    pace,
    status: target <= 0 ? "no-target" : actual + 1e-9 >= pace ? "on-track" : "behind",
  };
}

function numberSetting(env: Record<string, string | undefined>, key: string, fallback: number): number {
  const raw = env[key];
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}
