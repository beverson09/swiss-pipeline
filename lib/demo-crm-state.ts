import type { Touchpoint } from "./touchpoints";

export const demoExtras = new Map<string, Record<string, string>>();
export const demoTouches = new Map<string, Touchpoint[]>();
export const demoIntake = new Map<string, Array<"buyer" | "seller">>();

let seeded = false;

export function isDemoSeeded(): boolean {
  return seeded;
}

export function setDemoSeeded(value: boolean): void {
  seeded = value;
}

export function clearDemoCrm(): void {
  demoExtras.clear();
  demoTouches.clear();
  demoIntake.clear();
  seeded = false;
}
