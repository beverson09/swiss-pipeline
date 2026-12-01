import { randomBytes } from "crypto";
import type { ChecklistItem, PipelineId, RawDeal } from "./types";

type PortalRecord = { pipeline: PipelineId; pageId: string; token: string };

const globals = globalThis as typeof globalThis & {
  __srgPortal?: Map<string, PortalRecord>;
  __srgChecklist?: Map<string, ChecklistItem[]>;
};

function portals(): Map<string, PortalRecord> {
  if (!globals.__srgPortal) globals.__srgPortal = new Map();
  return globals.__srgPortal;
}

function checklists(): Map<string, ChecklistItem[]> {
  if (!globals.__srgChecklist) globals.__srgChecklist = new Map();
  return globals.__srgChecklist;
}

export function newPortalToken(): string {
  return randomBytes(24).toString("base64url");
}

export function rememberPortal(token: string, pipeline: PipelineId, pageId: string): void {
  if (!token) return;
  portals().set(token, { token, pipeline, pageId });
}

export function portalRecord(token: string): PortalRecord | undefined {
  return portals().get(token);
}

export function rememberDealTokens(pipeline: PipelineId, deals: RawDeal[]): void {
  for (const deal of deals) {
    if (deal.portalToken) rememberPortal(deal.portalToken, pipeline, deal.id);
  }
}

export function rememberChecklist(pageId: string, items: ChecklistItem[]): void {
  checklists().set(pageId, items.map((item) => ({ ...item })));
}

export function applyChecklistOverlay(deals: RawDeal[]): RawDeal[] {
  return deals.map((deal) => {
    if (deal.checklist && deal.checklist.length > 0) return deal;
    const saved = checklists().get(deal.id);
    return saved ? { ...deal, checklist: saved.map((item) => ({ ...item })) } : deal;
  });
}

export function clearRuntimeState(): void {
  portals().clear();
  checklists().clear();
}
