import { calendarDay, shiftDay } from "./calendar";
import { formatPersonName } from "./contacts";
import { demoExtras, demoIntake, demoTouches, isDemoSeeded, setDemoSeeded } from "./demo-crm-state";
import { insertDemoContact, listAllDemoContacts, mutateDemoContact } from "./demo-store";
import { PipelineError } from "./errors";
import { blankProfile, setField, splitMulti, type ContactProfile } from "./profile";
import type { Touchpoint } from "./touchpoints";
import type { RawDeal } from "./types";

function remember(id: string, values: Record<string, string>): void {
  demoExtras.set(id, { ...(demoExtras.get(id) ?? {}), ...values });
}

function seed(): void {
  if (isDemoSeeded()) return;
  setDemoSeeded(true);
  const today = calendarDay(Date.now());
  const on = (days: number, year: number) => `${year}-${shiftDay(today, days).slice(5)}`;
  remember("c1", {
    firstName: "Maria",
    lastName: "Alvarez",
    preferredName: "Maria",
    email: "maria.alvarez.example@example.com",
    birthday: on(6, 1988),
    spouseName: "Andre Alvarez",
    spouseBirthday: on(12, 1986),
    kids: "Lila, 7",
    kid1Birthday: on(20, 2019),
    weddingAnniversary: on(3, 2014),
    homeAnniversary: on(28, 2021),
    hobbies: "Sunday market and small duplex projects",
    gifts: "Skip scented candles",
    city: "Columbus",
    leadSource: "Referral",
    cadence: "14",
    personalNotes: "Wants a duplex she can live in for a year.",
    bestTime: "Evenings after 6",
  });
  remember("c2", {
    firstName: "Tom",
    email: "tom.brooks.example@example.com",
    nextFollowUp: shiftDay(today, -4),
  });
  remember("c5", { firstName: "Erik", email: "erik.larsen.example@example.com" });
  remember("c7", {
    firstName: "Jordan",
    email: "jordan.novak.example@example.com",
    leadStatus: "New Lead",
    leadSource: "Website",
  });
  remember("c8", {
    firstName: "Elena",
    email: "elena.ruiz.example@example.com",
    doNotEmail: "yes",
    birthday: on(2, 1991),
  });
  demoTouches.set("c1", [
    {
      id: "t-maria",
      title: "Outbound · Connected",
      date: shiftDay(today, -2),
      direction: "Outbound",
      outcome: "Connected",
      nextStep: "Send two Linden duplexes",
      nextFollowUp: shiftDay(today, 3),
      tidbit: "Daughter plays soccer on Saturdays.",
      gmail: null,
    },
  ]);
}

export function demoProfiles(): ContactProfile[] {
  seed();
  return listAllDemoContacts().map(profileFromDeal);
}

export function demoProfile(id: string): ContactProfile | null {
  seed();
  const deal = listAllDemoContacts().find((item) => item.id === id);
  return deal ? profileFromDeal(deal) : null;
}

export function demoTouchpoints(id: string): Touchpoint[] {
  seed();
  return (demoTouches.get(id) ?? []).map((item) => ({ ...item }));
}

export function demoIntakeKinds(id: string): Array<"buyer" | "seller"> {
  seed();
  return [...(demoIntake.get(id) ?? [])];
}

export function saveDemoProfile(id: string, changes: Record<string, string>): ContactProfile {
  seed();
  const current = demoProfile(id);
  if (!current) throw new PipelineError("That contact is not in the sample book.", 404);
  remember(id, changes);
  mutateDemoContact(id, (deal) => {
    if (changes.name) {
      deal.name = formatPersonName(changes.name);
      deal.clients = deal.name;
    }
    if (changes.phone !== undefined) deal.phone = changes.phone || null;
    if (changes.tier !== undefined) deal.tier = changes.tier || null;
    if (changes.leadStatus !== undefined) deal.leadStatus = changes.leadStatus || null;
    if (changes.nextFollowUp !== undefined) deal.nextFollowUp = changes.nextFollowUp || null;
    if (changes.lastContact !== undefined) deal.lastContactAt = changes.lastContact || null;
    if (changes.contactType !== undefined) deal.contactTypes = splitMulti(changes.contactType);
  });
  const next = demoProfile(id);
  if (!next) throw new PipelineError("That contact is not in the sample book.", 404);
  return next;
}

export function createDemoContact(input: { last: string; first: string; phone: string; email: string; type: "Buyer" | "Seller"; source: string }): ContactProfile {
  seed();
  const id = `c-${Math.random().toString(16).slice(2, 10)}`;
  const stored = `${input.last.trim()}, ${input.first.trim()}`;
  const now = new Date().toISOString();
  const deal: RawDeal = {
    id,
    name: formatPersonName(stored),
    stage: "",
    value: null,
    gci: null,
    probability: null,
    detail: input.source ? `Source ${input.source}` : "",
    clients: formatPersonName(stored),
    property: null,
    closingDate: null,
    listDate: null,
    nextStep: null,
    dealType: input.type,
    notionUrl: null,
    editedAt: now,
    phone: input.phone || null,
    unsorted: false,
    contactTypes: input.type === "Buyer" ? ["Investor Buyer"] : ["Seller"],
    buyerOrSeller: [input.type],
    suggestedType: null,
  };
  insertDemoContact(deal);
  remember(id, {
    name: stored,
    firstName: input.first.trim(),
    lastName: input.last.trim(),
    phone: input.phone,
    email: input.email,
    leadSource: input.source,
    contactType: (deal.contactTypes ?? []).join(" | "),
    leadStatus: "New Lead",
  });
  const profile = demoProfile(id);
  if (!profile) throw new PipelineError("The sample contact was not created.", 500);
  return profile;
}

export function logDemoTouch(
  id: string,
  input: { date: string; direction: string; outcome: string; nextStep: string; nextFollowUp: string; tidbit: string },
): Touchpoint {
  seed();
  if (!demoProfile(id)) throw new PipelineError("That contact is not in the sample book.", 404);
  const touch: Touchpoint = {
    id: `t-${Math.random().toString(16).slice(2, 10)}`,
    title: `${input.direction} · ${input.outcome}`,
    date: input.date,
    direction: input.direction,
    outcome: input.outcome,
    nextStep: input.nextStep || null,
    nextFollowUp: input.nextFollowUp || null,
    tidbit: input.tidbit || null,
    gmail: null,
  };
  demoTouches.set(id, [touch, ...(demoTouches.get(id) ?? [])]);
  mutateDemoContact(id, (deal) => {
    deal.lastContactAt = input.date;
    if (input.nextFollowUp) deal.nextFollowUp = input.nextFollowUp;
  });
  remember(id, { lastContact: input.date, ...(input.nextFollowUp ? { nextFollowUp: input.nextFollowUp } : {}) });
  return touch;
}

export function markDemoIntake(id: string, kind: "buyer" | "seller"): void {
  seed();
  const current = new Set(demoIntake.get(id) ?? []);
  current.add(kind);
  demoIntake.set(id, [...current]);
}

export function ensureDemoToken(id: string, token: string): void {
  seed();
  mutateDemoContact(id, (deal) => {
    if (!deal.portalToken) deal.portalToken = token;
  });
}

function profileFromDeal(deal: RawDeal): ContactProfile {
  const profile = blankProfile(deal.id, deal.name);
  profile.notionUrl = deal.notionUrl;
  profile.stage = deal.stage;
  profile.funnelType = deal.dealType;
  profile.portalToken = deal.portalToken ?? null;
  setField(profile, "phone", deal.phone ?? "");
  setField(profile, "tier", deal.tier ?? "");
  setField(profile, "leadStatus", deal.leadStatus ?? "");
  setField(profile, "nextFollowUp", (deal.nextFollowUp ?? "").slice(0, 10));
  setField(profile, "lastContact", (deal.lastContactAt ?? "").slice(0, 10));
  setField(profile, "contactType", (deal.contactTypes ?? []).join(" | "));
  const extra = demoExtras.get(deal.id) ?? {};
  for (const [key, value] of Object.entries(extra)) setField(profile, key, value);
  return profile;
}
