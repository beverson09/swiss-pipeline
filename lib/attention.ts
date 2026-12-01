import { daysSince } from "./aging";
import { isTerminalStage } from "./phases";

export function attentionThreshold(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.ATTENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1) return 14;
  return Math.min(365, Math.floor(raw));
}

/** Days since the later of the last Notion edit and the last contact. */
export function quietDays(editedAt: string, lastContactAt: string | null | undefined, now: number): number {
  const edited = daysSince(editedAt, now);
  if (!lastContactAt) return edited;
  return Math.min(edited, daysSince(lastContactAt, now));
}

export function needsAttention(
  stage: string,
  editedAt: string,
  lastContactAt: string | null | undefined,
  now: number,
  threshold = attentionThreshold(),
): boolean {
  if (isTerminalStage(stage)) return false;
  return quietDays(editedAt, lastContactAt, now) >= threshold;
}
