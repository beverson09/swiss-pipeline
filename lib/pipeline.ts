import { attentionThreshold } from "./attention";
import { checklistApplies, normalizeChecklist } from "./checklist";
import { contactStageList, pipelineSource, type FunnelTypeName } from "./contacts";
import { getConfig } from "./config";
import { demoStageNames, demoStageProperty } from "./demo-data";
import {
  assignDemoContact,
  findDemoByToken,
  getDemoContacts,
  getDemoDeals,
  moveDemoContact,
  moveDemoDeal,
  resetDemoStore,
  setDemoPortalToken,
  updateDemoChecklist,
} from "./demo-store";
import { PipelineError } from "./errors";
import { buildGoals, getTargets, setTargets, type GoalTargets } from "./goals";
import { assignLiveContact, findLiveDealByToken, loadLivePipeline, moveLiveDeal, saveLiveChecklist, saveLivePortalToken } from "./notion";
import { publicDeal, type PublicDeal } from "./portal-view";
import {
  applyChecklistOverlay,
  newPortalToken,
  portalRecord,
  rememberDealTokens,
  rememberPortal,
} from "./runtime-state";
import { buildWeeklySummary, type WeeklySummary } from "./summary";
import type { ChecklistItem, PipelineBundle, PipelineId, RawDeal } from "./types";

export async function loadPipeline(pipeline: PipelineId): Promise<PipelineBundle> {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  if (config.kind === "demo") {
    const contacts = pipeline !== "pm" && pipelineSource() === "contacts";
    return decorate({
      pipeline,
      mode: "demo",
      stageNames: contacts ? contactStageList(pipeline === "buyer" ? "Buyer" : "Seller") : demoStageNames(pipeline),
      deals: contacts ? getDemoContacts(pipeline) : getDemoDeals(pipeline),
      stageProperty: contacts ? "Funnel Stage" : demoStageProperty(pipeline),
      valueKind: pipeline === "pm" ? "fee" : "price",
      warnings: [],
      fetchedAt: new Date().toISOString(),
      checklistPersisted: true,
      source: contacts ? "contacts" : "deals",
      blankStageLabel: contacts ? "Unassigned" : undefined,
    });
  }
  return decorate(await loadLivePipeline(pipeline));
}

export async function moveDeal(pipeline: PipelineId, pageId: string, stage: string): Promise<PipelineBundle> {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  const nextStage = stage.trim();
  if (!nextStage || nextStage.length > 120) throw new PipelineError("Choose a stage.");
  if (config.kind === "demo") {
    if (pipeline !== "pm" && pipelineSource() === "contacts") moveDemoContact(pipeline, pageId, nextStage);
    else moveDemoDeal(pipeline, pageId, nextStage);
    return loadPipeline(pipeline);
  }
  await moveLiveDeal(pipeline, pageId, nextStage);
  return loadPipeline(pipeline);
}

export async function assignContact(pageId: string, funnelType: FunnelTypeName): Promise<void> {
  if (funnelType !== "Buyer" && funnelType !== "Seller") {
    throw new PipelineError("Choose Buyer or Seller.");
  }
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  if (pipelineSource() !== "contacts") {
    throw new PipelineError("Sorting contacts is available when PIPELINE_SOURCE is contacts.");
  }
  if (config.kind === "demo") {
    assignDemoContact(pageId, funnelType);
    return;
  }
  await assignLiveContact(pageId, funnelType);
}

export async function saveChecklist(
  pipeline: PipelineId,
  pageId: string,
  items: ChecklistItem[],
): Promise<{ checklist: ChecklistItem[]; persisted: boolean; warning?: string }> {
  if (!checklistApplies(pipeline)) {
    throw new PipelineError("The closing checklist is for buyer and seller deals.");
  }
  const checklist = normalizeChecklist(items);
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  if (config.kind === "demo") {
    updateDemoChecklist(pipeline, pageId, checklist);
    return { checklist, persisted: true };
  }
  const saved = await saveLiveChecklist(pageId, checklist);
  return { checklist, ...saved };
}

export async function createShareLink(
  pipeline: PipelineId,
  pageId: string,
  origin: string,
): Promise<{ url: string; persisted: boolean; warning?: string }> {
  const bundle = await loadPipeline(pipeline);
  const deal = bundle.deals.find((item) => item.id === pageId);
  if (!deal) throw new PipelineError("That card is not on this board.", 404);
  let token = deal.portalToken || undefined;
  let persisted = Boolean(token);
  let warning: string | undefined;
  if (!token) {
    token = newPortalToken();
    const config = getConfig();
    if (config.kind === "demo") {
      setDemoPortalToken(pipeline, pageId, token);
      persisted = true;
    } else {
      const saved = await saveLivePortalToken(pipeline, pageId, token);
      persisted = saved.persisted;
      warning = saved.warning;
    }
  }
  rememberPortal(token, pipeline, pageId);
  return { url: `${origin}/portal/${token}`, persisted, warning };
}

export async function loadPublicDeal(token: string): Promise<PublicDeal | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const found = await findSharedDeal(token);
  if (!found) return null;
  return publicDeal(found.deal, found.pipeline);
}

export async function loadGoals(): Promise<{ targets: GoalTargets; month: ReturnType<typeof buildGoals>["month"]; year: ReturnType<typeof buildGoals>["year"] }> {
  const deals = await allDeals();
  const targets = getTargets();
  const goals = buildGoals(deals, Date.now(), targets);
  return { targets, ...goals };
}

export function saveGoalTargets(partial: Partial<GoalTargets>): GoalTargets {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  return setTargets(partial);
}

export async function loadWeeklySummary(): Promise<WeeklySummary> {
  const groups = await Promise.all(
    (["buyer", "seller", "pm"] as PipelineId[]).map(async (pipeline) => {
      try {
        const bundle = await loadPipeline(pipeline);
        return { pipeline, deals: bundle.deals };
      } catch {
        return { pipeline, deals: [] as RawDeal[] };
      }
    }),
  );
  return buildWeeklySummary(groups, Date.now(), attentionThreshold());
}

async function allDeals(): Promise<RawDeal[]> {
  const groups = await Promise.all(
    (["buyer", "seller", "pm"] as PipelineId[]).map(async (pipeline) => {
      try {
        return (await loadPipeline(pipeline)).deals;
      } catch {
        return [] as RawDeal[];
      }
    }),
  );
  return groups.flat();
}

async function findSharedDeal(token: string): Promise<{ pipeline: PipelineId; deal: RawDeal } | null> {
  const config = getConfig();
  if (config.kind === "demo") {
    return findDemoByToken(token);
  }
  const known = portalRecord(token);
  if (known) {
    const bundle = await loadPipeline(known.pipeline);
    const deal = bundle.deals.find((item) => item.id === known.pageId);
    if (deal) return { pipeline: known.pipeline, deal };
  }
  if (config.kind === "live") {
    const found = await findLiveDealByToken(token);
    if (found) rememberPortal(token, found.pipeline, found.deal.id);
    return found;
  }
  return null;
}

function decorate(bundle: PipelineBundle): PipelineBundle {
  const deals = applyChecklistOverlay(bundle.deals);
  rememberDealTokens(bundle.pipeline, deals);
  return { ...bundle, deals, attentionDays: bundle.attentionDays ?? attentionThreshold() };
}

export function resetSampleBoard(): void {
  const config = getConfig();
  if (config.kind !== "demo") {
    throw new PipelineError("Reset is available while the app is running on sample data.");
  }
  resetDemoStore();
}
