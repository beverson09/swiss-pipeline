import { agingFor, daysSince } from "./aging";
import { needsAttention, quietDays } from "./attention";
import { checklistSummary, overdueItems } from "./checklist";
import { formatDate } from "./dates";
import { sumNumbers } from "./money";
import { assignStages, isTerminalStage, normalizeStage } from "./phases";
import type { PipelineBundle, PipelineId, PipelineView, RawDeal, ViewCard, ViewPhase } from "./types";

const AGING_RANK = { red: 0, amber: 1, fresh: 2, terminal: 3 } as const;

export function buildView(bundle: PipelineBundle, now = Date.now()): PipelineView {
  const assignment = assignStages(bundle.pipeline, bundle.stageNames);
  const phaseOfStage = new Map<string, string>();
  for (const phase of assignment.phases) {
    for (const stage of phase.stages) phaseOfStage.set(normalizeStage(stage), phase.id);
  }

  const blankLabel = bundle.blankStageLabel ?? "No stage yet";
  const unsortedDeals = bundle.deals.filter((deal) => deal.unsorted);
  const boardDeals = bundle.deals.filter((deal) => !deal.unsorted);
  const extras: string[] = [];
  for (const deal of boardDeals) {
    const key = normalizeStage(deal.stage);
    if (!key || phaseOfStage.has(key)) continue;
    if (!extras.some((stage) => normalizeStage(stage) === key)) extras.push(deal.stage);
  }

  const phases: ViewPhase[] = assignment.phases.map((phase) => ({
    id: phase.id,
    name: phase.name,
    kind: phase.kind,
    count: 0,
    value: 0,
    gci: 0,
    reached: null,
    conversionToNext: null,
    stages: phase.stages.map((name) => ({ name, count: 0, value: 0 })),
  }));

  if (extras.length > 0) {
    let other = phases.find((phase) => phase.kind === "other");
    if (!other) {
      other = {
        id: "other",
        name: "Other stages",
        kind: "other",
        count: 0,
        value: 0,
        gci: 0,
        reached: null,
        conversionToNext: null,
        stages: [],
      };
      phases.push(other);
    }
    for (const stage of extras) {
      if (!other.stages.some((column) => normalizeStage(column.name) === normalizeStage(stage))) {
        other.stages.push({ name: stage, count: 0, value: 0 });
      }
      phaseOfStage.set(normalizeStage(stage), other.id);
    }
  }

  const blankDeals = boardDeals.filter((deal) => !normalizeStage(deal.stage));
  if (blankDeals.length > 0 || blankLabel === "Unassigned") {
    phases.unshift({
      id: "unstaged",
      name: blankLabel === "Unassigned" ? "Unassigned" : "No stage",
      kind: "unstaged",
      count: 0,
      value: 0,
      gci: 0,
      reached: null,
      conversionToNext: null,
      stages: [{ name: blankLabel, count: 0, value: 0 }],
    });
  }

  const threshold = bundle.attentionDays ?? 14;
  const cards: ViewCard[] = boardDeals.map((deal) => toCard(deal, bundle.pipeline, phaseOfStage, now, threshold));
  const unsorted = unsortedDeals.map((deal) => toCard(deal, bundle.pipeline, phaseOfStage, now, threshold));

  for (const card of cards) {
    const phase = phases.find((item) => item.id === card.phaseId);
    if (!phase) continue;
    phase.count += 1;
    phase.value += card.value ?? 0;
    phase.gci += card.gci ?? 0;
    const columnName = card.stage.trim() ? card.stage : blankLabel;
    const column = phase.stages.find((stage) => normalizeStage(stage.name) === normalizeStage(columnName));
    if (!column) continue;
    column.count += 1;
    column.value += card.value ?? 0;
  }

  const flow = phases.filter((phase) => phase.kind === "flow");
  const flowIndex = new Map(flow.map((phase, index) => [phase.id, index]));
  const reached = flow.map(() => 0);
  for (const card of cards) {
    const index = flowIndex.get(card.phaseId);
    if (index === undefined) continue;
    for (let cursor = 0; cursor <= index; cursor += 1) reached[cursor] += 1;
  }
  flow.forEach((phase, index) => {
    phase.reached = reached[index] ?? 0;
    const nextReached = reached[index + 1];
    phase.conversionToNext =
      index < flow.length - 1 && phase.reached > 0 && nextReached !== undefined
        ? Math.round((100 * nextReached) / phase.reached)
        : null;
  });

  const active = cards.filter((card) => !isTerminalStage(card.stage));
  const gciValues = active.map((card) => card.gci).filter((value): value is number => value !== null);
  const leadBase = reached[0] ?? 0;
  const leadEnd = reached[flow.length - 1] ?? 0;

  cards.sort(compareCards);

  return {
    ...bundle,
    warnings: [...assignment.warnings, ...bundle.warnings],
    stats: {
      openValue: sumNumbers(active.map((card) => card.value)),
      openCount: active.length,
      leadToClosePct: flow.length > 0 && leadBase > 0 ? Math.round((100 * leadEnd) / leadBase) : null,
      stalled: active.filter((card) => card.days > 21).length,
      gci: bundle.valueKind === "price" && gciValues.length > 0 ? sumNumbers(gciValues) : null,
    },
    phases,
    cards,
    unsorted,
  };
}

function toCard(
  deal: RawDeal,
  pipeline: PipelineId,
  phaseOfStage: Map<string, string>,
  now: number,
  threshold: number,
): ViewCard {
  const stage = deal.stage.trim();
  const phaseId = stage ? (phaseOfStage.get(normalizeStage(stage)) ?? "other") : "unstaged";
  const editedDays = daysSince(deal.editedAt, now);
  const idle = quietDays(deal.editedAt, deal.lastContactAt, now);
  const days = deal.lastContactAt ? idle : editedDays;
  return {
    id: deal.id,
    name: deal.name,
    detail: deal.detail,
    stage,
    phaseId,
    value: deal.value,
    gci: deal.gci,
    probability: deal.probability,
    days,
    aging: agingFor(days, stage),
    closingLabel: formatDate(deal.closingDate),
    listLabel: formatDate(deal.listDate),
    nextStep: deal.nextStep,
    dealType: deal.dealType,
    notionUrl: deal.notionUrl,
    dual: /dual/i.test(deal.dealType ?? ""),
    quietDays: idle,
    needsAttention: needsAttention(stage, deal.editedAt, deal.lastContactAt, now, threshold),
    checklistOverdue: overdueItems(deal.checklist, now).length,
    nextChecklist: checklistSummary(pipeline, deal.checklist, now),
    phone: deal.phone ?? null,
    tier: deal.tier ?? null,
    followUpLabel: formatDate(deal.nextFollowUp ?? null),
    contactLabel: formatDate(deal.lastContactAt ?? null),
    suggestedType: deal.suggestedType ?? null,
  };
}

function compareCards(a: ViewCard, b: ViewCard): number {
  const rank = AGING_RANK[a.aging] - AGING_RANK[b.aging];
  if (rank !== 0) return rank;
  if (b.days !== a.days) return b.days - a.days;
  return a.name.localeCompare(b.name);
}
