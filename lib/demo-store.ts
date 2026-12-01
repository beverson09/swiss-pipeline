import { demoDeals, demoStageNames } from "./demo-data";
import { PipelineError } from "./errors";
import type { PipelineId, RawDeal } from "./types";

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
  return store()[pipeline].map((deal) => ({ ...deal }));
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

export function resetDemoStore(): void {
  globalStore.__srgDemo = fresh();
}
