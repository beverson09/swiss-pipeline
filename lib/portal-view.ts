import { checklistLabel, normalizeChecklist } from "./checklist";
import type { PipelineId, RawDeal } from "./types";

export type PublicChecklistStep = {
  label: string;
  due: string | null;
  done: boolean;
};

export type PublicDeal = {
  name: string;
  stage: string;
  property: string | null;
  steps: PublicChecklistStep[];
  questionnaireHref: string;
  questionnaireLabel: string;
  questionnairePlaceholder: boolean;
};

export function questionnaireLink(
  env: Record<string, string | undefined> = process.env,
  token?: string | null,
): {
  href: string;
  label: string;
  placeholder: boolean;
} {
  const raw = env.QUESTIONNAIRE_URL?.trim() ?? "";
  if (/^https?:\/\//i.test(raw)) {
    return { href: raw, label: "Open your questionnaire", placeholder: false };
  }
  if (token && /^[A-Za-z0-9_-]{8,}$/.test(token)) {
    return { href: `/intake/${token}`, label: "Open your questionnaire", placeholder: false };
  }
  return { href: "#questionnaire", label: "Questionnaire", placeholder: true };
}

/** Client-facing fields only. Internal notes, money, and other people stay off this page. */
export function publicDeal(deal: RawDeal, pipeline: PipelineId, env: Record<string, string | undefined> = process.env): PublicDeal {
  const link = questionnaireLink(env, deal.portalToken);
  const steps = normalizeChecklist(deal.checklist)
    .filter((item) => !item.done)
    .map((item) => ({
      label: checklistLabel(pipeline, item.id),
      due: item.due,
      done: false,
    }));
  return {
    name: deal.name,
    stage: deal.stage || "In progress",
    property: deal.property,
    steps,
    questionnaireHref: link.href,
    questionnaireLabel: link.label,
    questionnairePlaceholder: link.placeholder,
  };
}
