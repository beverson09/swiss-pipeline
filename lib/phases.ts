import type { PhaseKind, PipelineId } from "./types";

/**
 * Phase groups for the funnel. Columns on the board are still the exact
 * stage names returned by Notion (or the sample list). To regroup stages,
 * edit the names in this file. Matching ignores case and extra spaces.
 * A stage Notion adds later is placed beside its neighbors automatically.
 */
export type PhaseTemplate = {
  id: string;
  name: string;
  kind: Exclude<PhaseKind, "unstaged">;
  stageNames: string[];
};

export const PHASE_TEMPLATES: Record<PipelineId, PhaseTemplate[]> = {
  buyer: [
    { id: "lead", name: "Lead", kind: "flow", stageNames: ["1. New Lead", "2. Contacted"] },
    {
      id: "consult",
      name: "Consult",
      kind: "flow",
      stageNames: ["3. Consult Scheduled", "3b. Consult Held / Qualified"],
    },
    {
      id: "qualify",
      name: "Onboard & Qualify",
      kind: "flow",
      stageNames: [
        "4. Onboarding",
        "5. Agreement Signed",
        "6. Pre-Approved / POF Verified",
        "6. Pre-Approved / POF",
        "6b. Buy Box Set",
      ],
    },
    { id: "search", name: "Active Search", kind: "flow", stageNames: ["7. Active Search"] },
    { id: "offer", name: "Offer Out", kind: "flow", stageNames: ["8. Offer Submitted"] },
    {
      id: "contract",
      name: "Under Contract",
      kind: "flow",
      stageNames: [
        "9. Under Contract",
        "10. Inspection / Due Diligence",
        "11. Appraisal & Financing",
        "12. Clear to Close",
      ],
    },
    {
      id: "closed",
      name: "Closed",
      kind: "flow",
      stageNames: ["13. Closed", "14. Post-Close Nurture"],
    },
    {
      id: "lost",
      name: "Not moving",
      kind: "lost",
      stageNames: ["Lost", "Lost / Paused", "Dead", "On Hold", "Fell Through", "Cancelled", "Canceled", "Withdrawn"],
    },
  ],
  seller: [
    {
      id: "lead",
      name: "Lead",
      kind: "flow",
      stageNames: ["1. New Seller Lead", "2. Contacted", "2b. Listing Consult Scheduled"],
    },
    {
      id: "prep",
      name: "Prep & Valuation",
      kind: "flow",
      stageNames: [
        "3. Seller Questionnaire Sent",
        "3. Questionnaire Sent",
        "4. Docs Received",
        "5. Valuation Prepared",
        "6. Listing Presentation",
      ],
    },
    {
      id: "signed",
      name: "Listing Signed",
      kind: "flow",
      stageNames: ["7. Listing Agreement Signed", "8. Listing Prep", "9. Coming Soon"],
    },
    {
      id: "market",
      name: "Live on Market",
      kind: "flow",
      stageNames: ["10. Active", "10b. Showings / Feedback"],
    },
    {
      id: "contract",
      name: "Offers & Contract",
      kind: "flow",
      stageNames: [
        "11. Offers Received",
        "12. Under Contract",
        "12. Under Contract (Seller)",
        "13. Inspection / Negotiation",
        "14. Appraisal & Buyer Financing",
        "15. Clear to Close",
      ],
    },
    {
      id: "closed",
      name: "Closed",
      kind: "flow",
      stageNames: ["16. Closed", "17. Post-Close Nurture"],
    },
    {
      id: "lost",
      name: "Not moving",
      kind: "lost",
      stageNames: ["Lost", "Dead", "On Hold", "Fell Through", "Cancelled", "Canceled", "Withdrawn", "Expired", "Withdrawn / Expired"],
    },
  ],
  pm: [
    { id: "discovered", name: "Discovered", kind: "flow", stageNames: ["Discovered"] },
    {
      id: "vetting",
      name: "Vetting",
      kind: "flow",
      stageNames: ["Vetting", "Vetted - Qualified", "Vetted - Qualified / Not a Fit"],
    },
    { id: "intro", name: "Intro to BDM", kind: "flow", stageNames: ["Intro Sent to BDM"] },
    { id: "discussion", name: "In Discussion", kind: "flow", stageNames: ["BDM in Discussion"] },
    { id: "pma", name: "PMA Signed", kind: "flow", stageNames: ["PMA Signed"] },
    {
      id: "onboarded",
      name: "Onboarded / Fee",
      kind: "flow",
      stageNames: ["Onboarded", "Fee Paid", "Fee Paid / Lost"],
    },
    {
      id: "lost",
      name: "Not a Fit / Lost",
      kind: "lost",
      stageNames: ["Not a Fit", "Lost"],
    },
  ],
};

export const DEMO_STAGES: Record<PipelineId, string[]> = {
  buyer: [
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
  ],
  seller: [
    "1. New Seller Lead",
    "2. Contacted",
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
    "12. Under Contract",
    "13. Inspection / Negotiation",
    "14. Appraisal & Buyer Financing",
    "15. Clear to Close",
    "16. Closed",
    "17. Post-Close Nurture",
  ],
  pm: [
    "Discovered",
    "Vetting",
    "Vetted - Qualified",
    "Not a Fit",
    "Intro Sent to BDM",
    "BDM in Discussion",
    "PMA Signed",
    "Onboarded",
    "Fee Paid",
    "Lost",
  ],
};

const LOST_PATTERN =
  /not a fit|\blost\b|\bdead\b|disqualified|fell through|cancel|on hold|paused|withdrawn|expired/i;

export function normalizeStage(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

export function isTerminalStage(name: string): boolean {
  return /closed|post-close|fee paid|not a fit|\blost\b|\bdead\b|fell through|cancel|disqualified|withdrawn|expired|on hold/i.test(
    name,
  );
}

/** A settled buyer or seller closing, not a lost or cancelled file. */
export function isClosedWon(name: string): boolean {
  return /\bclosed\b|post-close/i.test(name);
}

export function isFeePaid(name: string): boolean {
  return /fee paid/i.test(name);
}

/** Referrals still being developed, before a management agreement is signed. */
export function isPmOpportunity(name: string): boolean {
  if (isTerminalStage(name) || isFeePaid(name)) return false;
  return !/pma signed|onboarded/i.test(name);
}

export type AssignedPhase = {
  id: string;
  name: string;
  kind: Exclude<PhaseKind, "unstaged">;
  stages: string[];
};

export type StageAssignment = {
  phases: AssignedPhase[];
  warnings: string[];
};

export function assignStages(pipeline: PipelineId, schemaStages: string[]): StageAssignment {
  const templates = PHASE_TEMPLATES[pipeline];
  const byName = new Map<string, PhaseTemplate>();
  for (const template of templates) {
    for (const stage of template.stageNames) {
      byName.set(normalizeStage(stage), template);
    }
  }

  const stages = uniqueStages(schemaStages);
  const direct = stages.map((stage) => byName.get(normalizeStage(stage)) ?? null);
  const templateHits = direct.filter((hit) => hit !== null).length;
  const lostTemplate = templates.find((template) => template.kind === "lost");

  function knownFlowId(index: number): string | null {
    const hit = direct[index];
    if (hit && hit.kind === "flow") return hit.id;
    return null;
  }

  const buckets = new Map<string, string[]>();
  const other: string[] = [];
  const absorbed: string[] = [];
  const unmatchedBoard = templateHits === 0;

  stages.forEach((stage, index) => {
    const hit = direct[index];
    if (hit) {
      pushBucket(buckets, hit.id, stage);
      return;
    }
    if (LOST_PATTERN.test(stage) && lostTemplate) {
      pushBucket(buckets, lostTemplate.id, stage);
      return;
    }
    if (unmatchedBoard) {
      other.push(stage);
      return;
    }
    let previous: string | null = null;
    for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
      const id = knownFlowId(cursor);
      if (id) {
        previous = id;
        break;
      }
    }
    let next: string | null = null;
    for (let cursor = index + 1; cursor < stages.length; cursor += 1) {
      const id = knownFlowId(cursor);
      if (id) {
        next = id;
        break;
      }
    }
    const destination = previous ?? next;
    if (!destination) {
      other.push(stage);
      return;
    }
    pushBucket(buckets, destination, stage);
    absorbed.push(stage);
  });

  const phases: AssignedPhase[] = [];
  for (const template of templates) {
    const grouped = buckets.get(template.id) ?? [];
    if (grouped.length === 0) continue;
    phases.push({ id: template.id, name: template.name, kind: template.kind, stages: grouped });
  }
  if (other.length > 0) {
    phases.push({ id: "other", name: "Other stages", kind: "other", stages: other });
  }

  const warnings: string[] = [];
  if (unmatchedBoard && stages.length > 0) {
    warnings.push(
      "None of the stage names matched the built-in phase groups. They are listed under Other stages, in Notion's order. Update lib/phases.ts if the names have changed.",
    );
  } else if (other.length > 0) {
    warnings.push(`These stages sit under Other stages: ${other.join(", ")}.`);
  }
  if (absorbed.length > 0) {
    warnings.push(
      `Newer stages were grouped with the nearest phase and still have their own columns: ${absorbed.join(", ")}.`,
    );
  }

  return { phases, warnings };
}

function uniqueStages(names: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = normalizeStage(trimmed);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
  }
  return unique;
}

function pushBucket(buckets: Map<string, string[]>, id: string, stage: string) {
  const list = buckets.get(id) ?? [];
  list.push(stage);
  buckets.set(id, list);
}
