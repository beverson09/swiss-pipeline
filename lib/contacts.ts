import { isTerminalStage, normalizeStage } from "./phases";

export const DEFAULT_CONTACTS_DATASOURCE_ID = "9d8e8a3a-1f72-4524-bd60-1485dd828463";

/** Buyer options BJ added on the Contacts Funnel Stage select. */
export const CONTACT_BUYER_STAGES = [
  "1. New Lead",
  "2. Contacted",
  "3. Consult Scheduled",
  "3b. Consult Held / Qualified",
  "4. Onboarding",
  "5. Agreement Signed",
  "6. Pre-Approved / POF Verified",
  "6b. Buy Box Set",
  "7. Active Search",
  "8. Offer Submitted",
  "9. Under Contract",
  "10. Inspection / Due Diligence",
  "11. Appraisal & Financing",
  "12. Clear to Close",
  "13. Closed",
  "14. Post-Close Nurture",
  "Lost / Paused",
];

/**
 * Seller options. "2. Contacted" is the shared buyer stage, so sellers use
 * "2b. Listing Consult Scheduled". Under contract is the seller-specific option.
 */
export const CONTACT_SELLER_STAGES = [
  "1. New Seller Lead",
  "2b. Listing Consult Scheduled",
  "3. Seller Questionnaire Sent",
  "4. Docs Received",
  "5. Valuation Prepared",
  "6. Listing Presentation",
  "7. Listing Agreement Signed",
  "8. Listing Prep",
  "9. Coming Soon",
  "10. Active",
  "10b. Showings / Feedback",
  "11. Offers Received",
  "12. Under Contract (Seller)",
  "13. Inspection / Negotiation",
  "14. Appraisal & Buyer Financing",
  "15. Clear to Close",
  "16. Closed",
  "17. Post-Close Nurture",
  "Withdrawn / Expired",
];

export type FunnelTypeName = "Buyer" | "Seller";

export function pipelineSource(env: Record<string, string | undefined> = process.env): "contacts" | "deals" {
  return env.PIPELINE_SOURCE?.trim().toLowerCase() === "deals" ? "deals" : "contacts";
}

export function contactsDataSourceId(env: Record<string, string | undefined> = process.env): string {
  const value = env.CONTACTS_DATASOURCE_ID?.trim();
  return value || DEFAULT_CONTACTS_DATASOURCE_ID;
}

/** Titles are stored "Last, First". Cards show "First Last". */
export function formatPersonName(title: string): string {
  const trimmed = title.trim();
  const comma = trimmed.indexOf(",");
  if (comma <= 0) return trimmed || "Untitled";
  const last = trimmed.slice(0, comma).trim();
  const first = trimmed.slice(comma + 1).trim();
  if (!first || !last) return trimmed;
  return `${first} ${last}`;
}

export function contactStageList(funnel: FunnelTypeName): string[] {
  return funnel === "Buyer" ? [...CONTACT_BUYER_STAGES] : [...CONTACT_SELLER_STAGES];
}

export function firstOpenStage(stages: string[]): string {
  return stages.find((stage) => !isTerminalStage(stage)) ?? stages[0] ?? "1. New Lead";
}

/**
 * Keep API option order. Known stages for this funnel stay. The other funnel's
 * stages are left out. Options that match neither list are appended so a new
 * stage still appears.
 */
export function stagesForFunnel(options: string[], funnel: FunnelTypeName): string[] {
  const mine = new Set(contactStageList(funnel).map(normalizeStage));
  const other = new Set(contactStageList(funnel === "Buyer" ? "Seller" : "Buyer").map(normalizeStage));
  const ordered: string[] = [];
  const novel: string[] = [];
  for (const name of options) {
    const key = normalizeStage(name);
    if (!key) continue;
    if (mine.has(key)) ordered.push(name);
    else if (!other.has(key)) novel.push(name);
  }
  if (ordered.length === 0) return [...options.filter((name) => name.trim())];
  return [...ordered, ...novel];
}

export const DEFAULT_EXCLUDED_CONTACT_TYPES = ["CPA", "Lender", "Contractor"];

export function exclusionLists(env: Record<string, string | undefined> = process.env): {
  leadStatuses: string[];
  tiers: string[];
  contactTypes: string[];
} {
  return {
    leadStatuses: splitList(env.EXCLUDE_LEAD_STATUSES),
    tiers: splitList(env.EXCLUDE_RELATIONSHIP_TIERS),
    contactTypes:
      env.EXCLUDE_CONTACT_TYPES === undefined ? [...DEFAULT_EXCLUDED_CONTACT_TYPES] : splitList(env.EXCLUDE_CONTACT_TYPES),
  };
}

/** Investor Buyer, Buyer, Seller, or any type whose name contains "client". */
export function isClientContactType(type: string): boolean {
  const name = type.trim().toLowerCase();
  if (!name) return false;
  if (name.includes("client")) return true;
  return name === "investor buyer" || name === "buyer" || name === "seller";
}

/**
 * Hide a contact only when it has Contact Types and every one of them is excluded.
 * A type is excluded when it is in EXCLUDE_CONTACT_TYPES or it is not client-like
 * (Investor Buyer, Buyer, Seller, or a name containing "client").
 * No Contact Type stays visible. One client-like type keeps the contact.
 */
export function hiddenByContactTypes(
  types: string[] | null | undefined,
  excluded: string[] = DEFAULT_EXCLUDED_CONTACT_TYPES,
): boolean {
  const present = (types ?? []).map((type) => type.trim()).filter(Boolean);
  if (present.length === 0) return false;
  return present.every((type) => {
    if (isClientContactType(type)) return false;
    const listed = excluded.some((item) => item.toLowerCase() === type.toLowerCase());
    return listed || !isClientContactType(type);
  });
}

/** Display hint only. Does not write Funnel Type. */
export function inferSuggestedType(
  contactTypes: string[] | null | undefined,
  buyerOrSeller: string[] | null | undefined,
): "Buyer" | "Seller" | null {
  const has = (values: string[] | null | undefined, name: string) =>
    (values ?? []).some((value) => value.trim().toLowerCase() === name);
  const investor = has(contactTypes, "investor buyer");
  const buyer = has(buyerOrSeller, "buyer");
  const seller = has(buyerOrSeller, "seller");
  if (seller && !buyer && !investor) return "Seller";
  if (buyer || seller || investor) return "Buyer";
  return null;
}

export function isExcludedContact(
  leadStatus: string | null | undefined,
  tier: string | null | undefined,
  lists = exclusionLists(),
): boolean {
  const match = (value: string | null | undefined, blocked: string[]) =>
    Boolean(value && blocked.some((item) => item.toLowerCase() === value.trim().toLowerCase()));
  return match(leadStatus, lists.leadStatuses) || match(tier, lists.tiers);
}

function splitList(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  return value.split("|").map((part) => part.trim()).filter(Boolean);
}
