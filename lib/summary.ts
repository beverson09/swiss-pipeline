import { calendarDay } from "./calendar";
import { checklistLabel, followUpsDue } from "./checklist";
import { daysSince } from "./aging";
import { isPmOpportunity, isTerminalStage } from "./phases";
import type { ChecklistItemId, PipelineId, RawDeal } from "./types";

export type SummaryDeal = {
  id: string;
  pipeline: PipelineId;
  name: string;
  stage: string;
  days: number;
};

export type SummaryFollowUp = SummaryDeal & {
  item: ChecklistItemId;
  label: string;
  due: string;
  overdue: boolean;
};

export type WeeklySummary = {
  generatedAt: string;
  attentionDays: number;
  stalled: SummaryDeal[];
  followUps: SummaryFollowUp[];
  pmOpportunities: Array<SummaryDeal & { fee: number | null; units: number | null }>;
};

export function buildWeeklySummary(
  groups: Array<{ pipeline: PipelineId; deals: RawDeal[] }>,
  now = Date.now(),
  attentionDays = 14,
): WeeklySummary {
  const stalled: SummaryDeal[] = [];
  const followUps: SummaryFollowUp[] = [];
  const pmOpportunities: WeeklySummary["pmOpportunities"] = [];
  const today = calendarDay(now);

  for (const group of groups) {
    for (const deal of group.deals) {
      const row = {
        id: deal.id,
        pipeline: group.pipeline,
        name: deal.name,
        stage: deal.stage,
        days: daysSince(deal.editedAt, now),
      };
      if (row.days > 21 && !isTerminalStage(deal.stage)) stalled.push(row);
      if (group.pipeline === "pm" && isPmOpportunity(deal.stage)) {
        pmOpportunities.push({ ...row, fee: deal.value, units: deal.units ?? null });
      }
      for (const item of followUpsDue(deal.checklist, now)) {
        if (!item.due) continue;
        followUps.push({
          ...row,
          item: item.id,
          label: checklistLabel(group.pipeline, item.id),
          due: item.due,
          overdue: item.due < today,
        });
      }
    }
  }

  stalled.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  followUps.sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  pmOpportunities.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));

  return { generatedAt: new Date(now).toISOString(), attentionDays, stalled, followUps, pmOpportunities };
}
