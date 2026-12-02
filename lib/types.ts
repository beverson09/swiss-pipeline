export type PipelineId = "buyer" | "seller" | "pm";

export type Aging = "fresh" | "amber" | "red" | "terminal";

export type ValueKind = "price" | "fee";

export type ChecklistItemId =
  | "inspection"
  | "appraisal"
  | "financing"
  | "title"
  | "walkthrough"
  | "closing";

export type ChecklistItem = {
  id: ChecklistItemId;
  due: string | null;
  done: boolean;
};

export type RawDeal = {
  id: string;
  name: string;
  stage: string;
  value: number | null;
  gci: number | null;
  probability: number | null;
  detail: string;
  clients: string | null;
  property: string | null;
  closingDate: string | null;
  listDate: string | null;
  nextStep: string | null;
  dealType: string | null;
  notionUrl: string | null;
  editedAt: string;
  lastContactAt?: string | null;
  units?: number | null;
  checklist?: ChecklistItem[] | null;
  portalToken?: string | null;
  bookedOn?: string | null;
  phone?: string | null;
  tier?: string | null;
  nextFollowUp?: string | null;
  leadStatus?: string | null;
  unsorted?: boolean;
  contactTypes?: string[];
  buyerOrSeller?: string[];
  suggestedType?: "Buyer" | "Seller" | null;
};

export type ViewCard = {
  id: string;
  name: string;
  detail: string;
  stage: string;
  phaseId: string;
  value: number | null;
  gci: number | null;
  probability: number | null;
  days: number;
  aging: Aging;
  closingLabel: string | null;
  listLabel: string | null;
  nextStep: string | null;
  dealType: string | null;
  notionUrl: string | null;
  dual: boolean;
  quietDays: number;
  needsAttention: boolean;
  checklistOverdue: number;
  nextChecklist: { label: string; dueLabel: string | null; overdue: boolean } | null;
  phone: string | null;
  tier: string | null;
  followUpLabel: string | null;
  contactLabel: string | null;
  suggestedType: "Buyer" | "Seller" | null;
};

export type ViewStage = {
  name: string;
  count: number;
  value: number;
};

export type PhaseKind = "flow" | "lost" | "other" | "unstaged";

export type ViewPhase = {
  id: string;
  name: string;
  kind: PhaseKind;
  count: number;
  value: number;
  gci: number;
  reached: number | null;
  conversionToNext: number | null;
  stages: ViewStage[];
};

export type PipelineStats = {
  openValue: number;
  openCount: number;
  leadToClosePct: number | null;
  stalled: number;
  gci: number | null;
};

export type PipelineBundle = {
  pipeline: PipelineId;
  mode: "demo" | "live";
  stageNames: string[];
  deals: RawDeal[];
  stageProperty: string;
  valueKind: ValueKind;
  warnings: string[];
  fetchedAt: string;
  attentionDays?: number;
  checklistPersisted?: boolean;
  source?: "contacts" | "deals";
  blankStageLabel?: string;
};

export type PipelineView = PipelineBundle & {
  stats: PipelineStats;
  phases: ViewPhase[];
  cards: ViewCard[];
  unsorted: ViewCard[];
};

export function isPipeline(value: unknown): value is PipelineId {
  return value === "buyer" || value === "seller" || value === "pm";
}
