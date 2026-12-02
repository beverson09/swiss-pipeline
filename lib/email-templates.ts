/**
 * Editable email drafts. The app never sends these.
 * Keep the voice warm and plain. The signature stays on every note.
 */
export const EMAIL_SIGNATURE = "BJ Everson | Realtor and Investor | Swiss Realty Group";

export type EmailTemplateId = "birthday" | "anniversary" | "overdue" | "post-close" | "new-lead";

export type EmailTemplate = {
  id: EmailTemplateId;
  label: string;
  subject: string;
  body: string;
};

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "birthday",
    label: "Birthday",
    subject: "Happy birthday, {{firstName}}",
    body: `Hi {{firstName}},

Happy birthday. I hope the day is an easy one, with a little time that is actually yours.

If a trip, a project, or the next property is on your mind this year, I'm around.

${EMAIL_SIGNATURE}`,
  },
  {
    id: "anniversary",
    label: "Anniversary",
    subject: "Thinking of you, {{firstName}}",
    body: `Hi {{firstName}},

{{occasion}} is coming up on {{occasionDate}}. I hope the day is a good one.

If you want a second set of eyes on the house, the tenants, or what comes next, just reply.

${EMAIL_SIGNATURE}`,
  },
  {
    id: "overdue",
    label: "Overdue follow-up",
    subject: "Checking in, {{firstName}}",
    body: `Hi {{firstName}},

I had a follow-up down for {{followUp}} and the date slipped past. No pressure at all. I wanted to see how things are sitting and whether the plan still feels right.

A short reply is plenty.

${EMAIL_SIGNATURE}`,
  },
  {
    id: "post-close",
    label: "Post-close check-in",
    subject: "How is the place treating you, {{firstName}}?",
    body: `Hi {{firstName}},

I hope the first stretch after closing has been a good one. If anything with the house, the tenants, or the paperwork is nagging at you, send it my way and I'll help sort it.

Glad we got this one across.

${EMAIL_SIGNATURE}`,
  },
  {
    id: "new-lead",
    label: "New-lead intro",
    subject: "Good to meet you, {{firstName}}",
    body: `Hi {{firstName}},

Thanks for reaching out. I work with people buying and selling small rental properties around Columbus, mostly one to four units.

If you tell me the area you care about, and whether cash flow or a longer hold matters more, I can send a tighter next step.

${EMAIL_SIGNATURE}`,
  },
];

export function renderTemplate(template: EmailTemplate, vars: Record<string, string>): { subject: string; body: string } {
  const fill = (source: string) => source.replace(/\{\{\s*([a-zA-Z0-9]+)\s*\}\}/g, (_match, key: string) => vars[key] ?? "");
  return { subject: fill(template.subject).trim(), body: fill(template.body).trim() };
}
