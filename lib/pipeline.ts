import { getConfig } from "./config";
import { demoStageNames, demoStageProperty } from "./demo-data";
import { getDemoDeals, moveDemoDeal, resetDemoStore } from "./demo-store";
import { PipelineError } from "./errors";
import { loadLivePipeline, moveLiveDeal } from "./notion";
import type { PipelineBundle, PipelineId } from "./types";

export async function loadPipeline(pipeline: PipelineId): Promise<PipelineBundle> {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  if (config.kind === "demo") {
    return {
      pipeline,
      mode: "demo",
      stageNames: demoStageNames(pipeline),
      deals: getDemoDeals(pipeline),
      stageProperty: demoStageProperty(pipeline),
      valueKind: pipeline === "pm" ? "fee" : "price",
      warnings: [],
      fetchedAt: new Date().toISOString(),
    };
  }
  return loadLivePipeline(pipeline);
}

export async function moveDeal(pipeline: PipelineId, pageId: string, stage: string): Promise<PipelineBundle> {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  const nextStage = stage.trim();
  if (!nextStage || nextStage.length > 120) throw new PipelineError("Choose a stage.");
  if (config.kind === "demo") {
    moveDemoDeal(pipeline, pageId, nextStage);
    return loadPipeline(pipeline);
  }
  await moveLiveDeal(pipeline, pageId, nextStage);
  return loadPipeline(pipeline);
}

export function resetSampleBoard(): void {
  const config = getConfig();
  if (config.kind !== "demo") {
    throw new PipelineError("Reset is available while the app is running on sample data.");
  }
  resetDemoStore();
}
