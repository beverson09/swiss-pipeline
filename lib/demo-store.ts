import { demoDeals, demoStageNames } from "./demo-data";
import { PipelineError } from "./errors";
import { clearRuntimeState } from "./runtime-state";
import type { ChecklistItem, PipelineId, RawDeal } from "./types";

type Store = Record<PipelineId, RawDeal[]>;

const globalStore = globalThis as typeof globalThis & { __srgDemo?: Store };

function fresh(): Store {
  return {
    buyer: demoDeals("buyer"),
    seller: demoDeals("seller"),
    pm: demoDeals("pm"),
  };
}

function store(): Store {
  if (!globalStore.__srgDemo) globalStore.__srgDemo = fresh();
  return globalStore.__srgDemo;
}

export function getDemoDeals(pipeline: PipelineId): RawDeal[] {
  return store()[pipeline].map((deal) => ({
    ...deal,
    checklist: deal.checklist?.map((item) => ({ ...item })) ?? null,
  }));
}

export function moveDemoDeal(pipeline: PipelineId, id: string, stage: string): void {
  if (!demoStageNames(pipeline).includes(stage)) {
    throw new PipelineError(`"${stage}" is not a stage on the sample board.`);
  }
  const deal = store()[pipeline].find((item) => item.id === id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  if (deal.stage === stage) return;
  deal.stage = stage;
  deal.editedAt = new Date().toISOString();
}

export function updateDemoChecklist(pipeline: PipelineId, id: string, items: ChecklistItem[]): void {
  const deal = store()[pipeline].find((item) => item.id === id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  deal.checklist = items.map((item) => ({ ...item }));
}

export function setDemoPortalToken(pipeline: PipelineId, id: string, token: string): void {
  const deal = store()[pipeline].find((item) => item.id === id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  deal.portalToken = token;
}

export function findDemoDeal(pipeline: PipelineId, id: string): RawDeal | undefined {
  return getDemoDeals(pipeline).find((deal) => deal.id === id);
}

export function findDemoByToken(token: string): { pipeline: PipelineId; deal: RawDeal } | null {
  for (const pipeline of ["buyer", "seller", "pm"] as PipelineId[]) {
    const deal = getDemoDeals(pipeline).find((item) => item.portalToken === token);
    if (deal) return { pipeline, deal };
  }
  return null;
}

export function resetDemoStore(): void {
  globalStore.__srgDemo = fresh();
  clearRuntimeState();
}
