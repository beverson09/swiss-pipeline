import { EMAIL_TEMPLATES, renderTemplate, type EmailTemplateId } from "./email-templates";
import { checked, fieldValue, greetingName, isOverdueFollowUp, nextAnnual, type ContactProfile } from "./profile";

export type EmailDraft = {
  id: string;
  contactId: string;
  to: string;
  name: string;
  template: EmailTemplateId;
  label: string;
  subject: string;
  body: string;
  gmailUrl: string;
};

export function buildEmailQueue(profiles: ContactProfile[], today: string): EmailDraft[] {
  const drafts: EmailDraft[] = [];
  for (const profile of profiles) {
    if (checked(fieldValue(profile, "doNotEmail"))) continue;
    const to = fieldValue(profile, "email").trim();
    if (!to || !to.includes("@")) continue;
    const firstName = greetingName(profile);
    const base = { firstName, fullName: profile.name, followUp: fieldValue(profile, "nextFollowUp").slice(0, 10) || "a recent date" };
    const add = (templateId: EmailTemplateId, extra: Record<string, string> = {}, key: string = templateId) => {
      const template = EMAIL_TEMPLATES.find((item) => item.id === templateId);
      if (!template) return;
      const rendered = renderTemplate(template, { ...base, ...extra });
      drafts.push({
        id: `${profile.id}:${key}`,
        contactId: profile.id,
        to,
        name: profile.name,
        template: templateId,
        label: template.label,
        subject: rendered.subject,
        body: rendered.body,
        gmailUrl: gmailComposeUrl(to, rendered.subject, rendered.body),
      });
    };
    const birthday = nextAnnual(fieldValue(profile, "birthday"), today);
    if (birthday && birthday.daysUntil <= 14) add("birthday", { occasionDate: birthday.date, occasion: "Your birthday" });
    for (const spec of [
      ["weddingAnniversary", "Your wedding anniversary"],
      ["homeAnniversary", "Your home-purchase anniversary"],
    ] as const) {
      const next = nextAnnual(fieldValue(profile, spec[0]), today);
      if (next && next.daysUntil <= 14) add("anniversary", { occasionDate: next.date, occasion: spec[1] }, spec[0]);
    }
    if (isOverdueFollowUp(fieldValue(profile, "nextFollowUp"), today) && fieldValue(profile, "nextFollowUp").slice(0, 10) < today) {
      add("overdue");
    }
    if (/\bclosed\b|post-close/i.test(profile.stage)) add("post-close");
    if (fieldValue(profile, "leadStatus").trim().toLowerCase() === "new lead") add("new-lead");
  }
  return drafts;
}

export function gmailComposeUrl(to: string, subject: string, body: string): string {
  const build = (text: string) => {
    const params = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body: text });
    return `https://mail.google.com/mail/?${params.toString()}`;
  };
  const full = build(body);
  if (full.length <= 1800) return full;
  return build(`${body.slice(0, 700)}\n\n(The rest of the draft is in the app. Paste it before you send.)`);
}
