import { contactStageList, firstOpenStage, hiddenByContactTypes, type FunnelTypeName } from "./contacts";
import { clearDemoCrm } from "./demo-crm-state";
import { demoDeals, demoStageNames, sampleContacts } from "./demo-data";
import { PipelineError } from "./errors";
import { clearRuntimeState } from "./runtime-state";
import type { ChecklistItem, PipelineId, RawDeal } from "./types";

type Store = {
  deals: Record<PipelineId, RawDeal[]>;
  contacts: RawDeal[];
};

const globalStore = globalThis as typeof globalThis & { __srgDemo?: Store | Record<PipelineId, RawDeal[]> };

function fresh(): Store {
  return {
    deals: {
      buyer: demoDeals("buyer"),
      seller: demoDeals("seller"),
      pm: demoDeals("pm"),
    },
    contacts: sampleContacts(),
  };
}

function isStore(value: Store | Record<PipelineId, RawDeal[]> | undefined): value is Store {
  return Boolean(value && "deals" in value && "contacts" in value);
}

function store(): Store {
  if (!isStore(globalStore.__srgDemo)) globalStore.__srgDemo = fresh();
  return globalStore.__srgDemo;
}

function copyDeal(deal: RawDeal): RawDeal {
  return { ...deal, checklist: deal.checklist?.map((item) => ({ ...item })) ?? null };
}

export function getDemoDeals(pipeline: PipelineId): RawDeal[] {
  return store().deals[pipeline].map(copyDeal);
}

export function getDemoContacts(pipeline: "buyer" | "seller"): RawDeal[] {
  return store()
    .contacts.filter((contact) => !hiddenByContactTypes(contact.contactTypes))
    .filter((contact) => (pipeline === "buyer" ? contact.dealType === "Buyer" || contact.unsorted : contact.dealType === "Seller"))
    .map(copyDeal);
}

export function moveDemoDeal(pipeline: PipelineId, id: string, stage: string): void {
  if (!demoStageNames(pipeline).includes(stage)) {
    throw new PipelineError(`"${stage}" is not a stage on the sample board.`);
  }
  const deal = store().deals[pipeline].find((item) => item.id === id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  if (deal.stage === stage) return;
  deal.stage = stage;
  deal.editedAt = new Date().toISOString();
}

export function moveDemoContact(pipeline: "buyer" | "seller", id: string, stage: string): void {
  const contact = store().contacts.find((item) => item.id === id);
  if (!contact || contact.unsorted) throw new PipelineError("That sample contact is not on this board.", 404);
  const allowed = new Set(contactStageList(pipeline === "buyer" ? "Buyer" : "Seller"));
  if (stage !== "Unassigned" && !allowed.has(stage)) {
    throw new PipelineError(`"${stage}" is not a ${pipeline} funnel stage.`);
  }
  contact.stage = stage === "Unassigned" ? "" : stage;
  contact.editedAt = new Date().toISOString();
}

export function assignDemoContact(id: string, funnelType: FunnelTypeName): void {
  const contact = store().contacts.find((item) => item.id === id);
  if (!contact) throw new PipelineError("That sample contact is not on this board.", 404);
  contact.dealType = funnelType;
  contact.unsorted = false;
  contact.stage = firstOpenStage(contactStageList(funnelType));
  contact.editedAt = new Date().toISOString();
}

export function updateDemoChecklist(pipeline: PipelineId, id: string, items: ChecklistItem[]): void {
  const deal = findMutable(pipeline, id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  deal.checklist = items.map((item) => ({ ...item }));
}

export function setDemoPortalToken(pipeline: PipelineId, id: string, token: string): void {
  const deal = findMutable(pipeline, id);
  if (!deal) throw new PipelineError("That sample card is not on this board.", 404);
  deal.portalToken = token;
}

export function findDemoByToken(token: string): { pipeline: PipelineId; deal: RawDeal } | null {
  for (const pipeline of ["buyer", "seller", "pm"] as PipelineId[]) {
    const deal = store().deals[pipeline].find((item) => item.portalToken === token);
    if (deal) return { pipeline, deal: copyDeal(deal) };
  }
  const contact = store().contacts.find((item) => item.portalToken === token);
  if (!contact) return null;
  return { pipeline: contact.dealType === "Seller" ? "seller" : "buyer", deal: copyDeal(contact) };
}

export function listAllDemoContacts(): RawDeal[] {
  return store().contacts.map(copyDeal);
}

export function mutateDemoContact(id: string, update: (deal: RawDeal) => void): RawDeal {
  const deal = store().contacts.find((item) => item.id === id);
  if (!deal) throw new PipelineError("That contact is not in the sample book.", 404);
  update(deal);
  deal.editedAt = new Date().toISOString();
  return copyDeal(deal);
}

export function insertDemoContact(deal: RawDeal): void {
  store().contacts.unshift(deal);
}

export function resetDemoStore(): void {
  globalStore.__srgDemo = fresh();
  clearRuntimeState();
  clearDemoCrm();
}

function findMutable(pipeline: PipelineId, id: string): RawDeal | undefined {
  return (
    store().contacts.find((item) => item.id === id) ??
    store().deals[pipeline].find((item) => item.id === id)
  );
}
