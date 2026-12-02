export type Touchpoint = {
  id: string;
  title: string;
  date: string | null;
  direction: string | null;
  outcome: string | null;
  nextStep: string | null;
  nextFollowUp: string | null;
  tidbit: string | null;
  gmail: string | null;
};

export const TOUCH_OUTCOMES = [
  "Connected",
  "Left Message",
  "No Response",
  "Replied",
  "Appointment Set",
  "Referral Received",
  "Unsubscribed",
] as const;

export const TOUCH_DIRECTIONS = ["Outbound", "Inbound"] as const;

export function touchpointPropertyNames(env: Record<string, string | undefined> = process.env) {
  const read = (key: string, fallback: string) => (env[key]?.trim() ? env[key].trim() : fallback);
  return {
    contact: read("TOUCH_CONTACT_PROP", "Contact(s)"),
    date: read("TOUCH_DATE_PROP", "Date"),
    direction: read("TOUCH_DIRECTION_PROP", "Direction"),
    outcome: read("TOUCH_OUTCOME_PROP", "Outcome"),
    nextStep: read("TOUCH_NEXT_STEP_PROP", "Next Step"),
    nextFollowUp: read("TOUCH_NEXT_FOLLOW_UP_PROP", "Next Follow-Up"),
    gmail: read("TOUCH_GMAIL_PROP", "Gmail Thread Link"),
    tidbit: read("TOUCH_TIDBIT_PROP", "Personal Tidbits Learned"),
    deal: read("TOUCH_DEAL_PROP", "Deal"),
    buyBox: read("TOUCH_BUY_BOX_PROP", "Buy Box"),
  };
}
