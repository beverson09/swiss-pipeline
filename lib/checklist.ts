import { calendarDay, shiftDay } from "./calendar";
import { formatDate } from "./dates";
import type { ChecklistItem, ChecklistItemId, PipelineId } from "./types";

export const CHECKLIST_IDS: ChecklistItemId[] = [
  "inspection",
  "appraisal",
  "financing",
  "title",
  "walkthrough",
  "closing",
];

const BUYER_LABELS: Record<ChecklistItemId, string> = {
  inspection: "Inspection",
  appraisal: "Appraisal",
  financing: "Financing",
  title: "Title",
  walkthrough: "Final walkthrough",
  closing: "Closing",
};

const SELLER_LABELS: Record<ChecklistItemId, string> = {
  inspection: "Inspection",
  appraisal: "Appraisal",
  financing: "Buyer financing",
  title: "Title",
  walkthrough: "Final walkthrough",
  closing: "Closing",
};

export function checklistApplies(pipeline: PipelineId): boolean {
  return pipeline === "buyer" || pipeline === "seller";
}

export function checklistLabel(pipeline: PipelineId, id: ChecklistItemId): string {
  const labels = pipeline === "seller" ? SELLER_LABELS : BUYER_LABELS;
  return labels[id];
}

export function emptyChecklist(): ChecklistItem[] {
  return CHECKLIST_IDS.map((id) => ({ id, due: null, done: false }));
}

export function normalizeChecklist(items: ChecklistItem[] | null | undefined): ChecklistItem[] {
  const byId = new Map((items ?? []).map((item) => [item.id, item]));
  return CHECKLIST_IDS.map((id) => {
    const found = byId.get(id);
    const due = found?.due && /^\d{4}-\d{2}-\d{2}$/.test(found.due) ? found.due : null;
    return { id, due, done: Boolean(found?.done) };
  });
}

export function parseChecklist(raw: string | null | undefined): ChecklistItem[] | null {
  if (!raw?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : isItems(parsed)
        ? parsed.items
        : null;
    if (!items) return null;
    const known = new Set<string>(CHECKLIST_IDS);
    const cleaned: ChecklistItem[] = [];
    for (const item of items) {
      if (!isItem(item) || !known.has(item.id)) continue;
      cleaned.push({
        id: item.id,
        due: typeof item.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.due) ? item.due : null,
        done: item.done === true,
      });
    }
    return cleaned.length > 0 ? normalizeChecklist(cleaned) : null;
  } catch {
    return null;
  }
}

export function serializeChecklist(items: ChecklistItem[]): string {
  return JSON.stringify({ items: normalizeChecklist(items) });
}

export function overdueItems(items: ChecklistItem[] | null | undefined, now: number): ChecklistItem[] {
  const today = calendarDay(now);
  return normalizeChecklist(items).filter((item) => !item.done && item.due !== null && item.due < today);
}

export function nextChecklistItem(items: ChecklistItem[] | null | undefined): ChecklistItem | null {
  const open = normalizeChecklist(items).filter((item) => !item.done);
  const dated = open
    .filter((item) => item.due)
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  return dated[0] ?? open[0] ?? null;
}

export function followUpsDue(items: ChecklistItem[] | null | undefined, now: number): ChecklistItem[] {
  const limit = shiftDay(calendarDay(now), 7);
  return normalizeChecklist(items).filter((item) => !item.done && item.due !== null && item.due <= limit);
}

export function checklistSummary(
  pipeline: PipelineId,
  items: ChecklistItem[] | null | undefined,
  now: number,
): { label: string; dueLabel: string | null; overdue: boolean } | null {
  const next = nextChecklistItem(items);
  if (!next) return null;
  const today = calendarDay(now);
  return {
    label: checklistLabel(pipeline, next.id),
    dueLabel: next.due ? formatDate(next.due) : null,
    overdue: Boolean(next.due && next.due < today),
  };
}

function isItems(value: unknown): value is { items: unknown[] } {
  return typeof value === "object" && value !== null && Array.isArray((value as { items?: unknown }).items);
}

function isItem(value: unknown): value is { id: ChecklistItemId; due?: unknown; done?: unknown } {
  return typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "string";
}
