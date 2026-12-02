import { shiftDay, calendarDay } from "./calendar";
import { formatPersonName, hiddenByContactTypes, inferSuggestedType } from "./contacts";
import { DEMO_STAGES } from "./phases";
import type { ChecklistItem, PipelineId, RawDeal } from "./types";

type Seed = {
  id: string;
  name: string;
  stage: string;
  value: number | null;
  days: number;
  detail: string;
  property?: string;
  nextStep?: string;
  dealType?: string;
  probability?: number;
  closingIn?: number;
  listedDaysAgo?: number;
  gci?: number | null;
  units?: number;
  contactDays?: number;
  bookedIn?: number;
  checklist?: ChecklistItem[];
};

function isoDate(offsetDays: number, now: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toDeal(seed: Seed, now: number, kind: "price" | "fee"): RawDeal {
  const gci = kind === "price" ? (seed.gci === undefined ? Math.round((seed.value ?? 0) * 0.025) : seed.gci) : null;
  return {
    id: seed.id,
    name: seed.name,
    stage: seed.stage,
    value: seed.value,
    gci,
    probability: seed.probability ?? null,
    detail: seed.detail,
    clients: seed.name,
    property: seed.property ?? null,
    closingDate: seed.closingIn === undefined ? null : isoDate(seed.closingIn, now),
    listDate: seed.listedDaysAgo === undefined ? null : isoDate(-seed.listedDaysAgo, now),
    nextStep: seed.nextStep ?? null,
    dealType: seed.dealType ?? null,
    notionUrl: null,
    editedAt: new Date(now - seed.days * 86_400_000).toISOString(),
    lastContactAt:
      seed.contactDays === undefined ? null : new Date(now - seed.contactDays * 86_400_000).toISOString(),
    units: seed.units ?? null,
    checklist: seed.checklist?.map((item) => ({
      ...item,
      due: item.due === null ? null : shiftDay(calendarDay(now), Number(item.due)),
    })),
    portalToken: null,
    bookedOn: seed.bookedIn === undefined ? null : isoDate(seed.bookedIn, now),
  };
}

const BUYERS: Seed[] = [
  { id: "b1", name: "Maria Alvarez", stage: "1. New Lead", value: 240000, days: 2, detail: "Duplex · Hilltop · DSCR", property: "Hilltop duplex", nextStep: "Intro call", probability: 20 },
  { id: "b2", name: "Kwame Osei", stage: "1. New Lead", value: 300000, days: 9, detail: "2–4 units · Linden · Cash", property: "Linden multi", nextStep: "Send buyer guide", probability: 15 },
  { id: "b3", name: "Priya Patel", stage: "2. Contacted", value: 180000, days: 4, detail: "SFR rental · Whitehall", property: "Whitehall SFR", nextStep: "Book consult", probability: 25 },
  { id: "b4", name: "Tom Brooks", stage: "2. Contacted", value: 360000, days: 25, detail: "Triplex · Franklinton", property: "Franklinton triplex", nextStep: "Re-engage", probability: 10 },
  { id: "b5", name: "Elena Ruiz", stage: "2. Contacted", value: 275000, days: 12, detail: "Duplex · South Side · FHA", property: "South Side duplex", nextStep: "Book consult", probability: 30 },
  { id: "b6", name: "Jordan Novak", stage: "3. Consult Scheduled", value: 520000, days: 3, detail: "Fourplex · Clintonville", property: "Clintonville fourplex", nextStep: "Consult Thursday", probability: 40 },
  { id: "b7", name: "Sam Whitaker", stage: "3b. Consult Held / Qualified", value: 310000, days: 6, detail: "Duplex · Merion Village", property: "Merion Village duplex", nextStep: "Send buyer agreement", probability: 50 },
  { id: "b8", name: "Grace Lindqvist", stage: "3b. Consult Held / Qualified", value: 150000, days: 18, detail: "BRRRR SFR · Linden", property: "Linden SFR", nextStep: "Agreement follow-up", probability: 35 },
  { id: "b9", name: "Daniel Weber", stage: "6. Pre-Approved / POF Verified", value: 400000, days: 5, detail: "2–4 units · Near East · DSCR", property: "Near East multi", nextStep: "Set buy box", probability: 55 },
  { id: "b10", name: "Aisha Bello", stage: "6b. Buy Box Set", value: 220000, days: 2, detail: "Duplex · Hilltop · Hard money", property: "Hilltop duplex", nextStep: "Start MLS alerts", probability: 60 },
  { id: "b11", name: "André Moreau", stage: "7. Active Search", value: 450000, days: 11, detail: "Triplex · German Village edge", property: "German Village edge", nextStep: "Tour Saturday", dealType: "Dual / Both Sides", probability: 45 },
  { id: "b12", name: "Lily Chen", stage: "7. Active Search", value: 340000, days: 27, detail: "Duplex · Old North", property: "Old North duplex", nextStep: "Refresh buy box", probability: 30 },
  { id: "b13", name: "Paolo Rossi", stage: "8. Offer Submitted", value: 480000, days: 1, detail: "Fourplex · Westgate", property: "Westgate fourplex", nextStep: "Offer expires Wednesday", probability: 70 },
  {
    id: "b14",
    name: "Nora Haddad",
    stage: "10. Inspection / Due Diligence",
    value: 235000,
    days: 4,
    detail: "Duplex · Linden",
    property: "Linden duplex",
    nextStep: "Inspection response Friday",
    closingIn: 18,
    probability: 80,
    checklist: [
      { id: "inspection", due: "-1", done: false },
      { id: "appraisal", due: "5", done: false },
      { id: "financing", due: "12", done: false },
      { id: "title", due: null, done: false },
      { id: "walkthrough", due: "16", done: false },
      { id: "closing", due: "18", done: false },
    ],
  },
  { id: "b15", name: "Erik Larsen", stage: "13. Closed", value: 330000, days: 3, detail: "Triplex · Hilltop", property: "Hilltop triplex", nextStep: "Intro to property management", probability: 100, closingIn: 0, bookedIn: 0 },
];

const SELLERS: Seed[] = [
  { id: "s1", name: "Hannah Price", stage: "1. New Seller Lead", value: 260000, days: 3, detail: "Duplex · Hilltop · tired landlord", property: "Hilltop duplex", nextStep: "Call back" },
  { id: "s2", name: "Marcus Dunn", stage: "2. Contacted", value: 610000, days: 8, detail: "Fourplex · Weinland Park", property: "Weinland Park fourplex", nextStep: "Schedule consult" },
  { id: "s3", name: "Olivia Grant", stage: "2b. Listing Consult Scheduled", value: 225000, days: 2, detail: "SFR rental · Grove City", property: "Grove City SFR", nextStep: "Consult Monday" },
  { id: "s4", name: "Victor Ames", stage: "5. Valuation Prepared", value: 395000, days: 6, detail: "Triplex · Olde Towne East", property: "Olde Towne East triplex", nextStep: "Rent roll review" },
  { id: "s5", name: "Rachel Stone", stage: "6. Listing Presentation", value: 420000, days: 1, detail: "Duplex · Clintonville", property: "Clintonville duplex", nextStep: "Present Tuesday" },
  { id: "s6", name: "Ben Okafor", stage: "8. Listing Prep", value: 289000, days: 9, detail: "Duplex · South Side", property: "South Side duplex", nextStep: "Photos Friday" },
  { id: "s7", name: "Claire Fontaine", stage: "10b. Showings / Feedback", value: 699000, days: 23, detail: "Fourplex · Italian Village", property: "Italian Village fourplex", nextStep: "Price review", listedDaysAgo: 23 },
  {
    id: "s8",
    name: "Henry Walsh",
    stage: "12. Under Contract",
    value: 245000,
    days: 5,
    detail: "SFR · Reynoldsburg",
    property: "Reynoldsburg SFR",
    nextStep: "Appraisal ordered",
    closingIn: 21,
    checklist: [
      { id: "inspection", due: "-10", done: true },
      { id: "appraisal", due: "2", done: false },
      { id: "financing", due: "3", done: false },
      { id: "title", due: "-2", done: true },
      { id: "walkthrough", due: "18", done: false },
      { id: "closing", due: "21", done: false },
    ],
  },
  { id: "s9", name: "Iris Moreno", stage: "16. Closed", value: 215000, days: 10, detail: "Duplex · Hilltop", property: "Hilltop duplex", nextStep: "Ask for a review" },
];

const REFERRALS: Seed[] = [
  { id: "p1", name: "Dana Reyes", stage: "Discovered", value: 500, days: 4, units: 2, detail: "Duplex · 2 units · Facebook group", property: "Hilltop duplex", nextStep: "Vet the referral" },
  { id: "p2", name: "Chris Holt", stage: "Discovered", value: 200, days: 1, units: 1, detail: "SFR · 1 unit · BiggerPockets", property: "Whitehall SFR", nextStep: "Find contact info" },
  { id: "p3", name: "Monica Vega", stage: "Vetting", value: 1000, days: 3, units: 4, detail: "Fourplex · 4 units · Referral", property: "Westgate fourplex", nextStep: "Vetting call" },
  { id: "p4", name: "Ian Fischer", stage: "Vetted - Qualified", value: 750, days: 2, units: 3, detail: "Triplex · 3 units · Meetup", property: "Franklinton triplex", nextStep: "Send intro email" },
  { id: "p5", name: "Tara Quinn", stage: "Intro Sent to BDM", value: 1800, days: 5, units: 6, detail: "Small multi · 6 units · LinkedIn", property: "Linden six-unit", nextStep: "Book a walkthrough" },
  { id: "p6", name: "Leo Martins", stage: "BDM in Discussion", value: 500, days: 16, units: 2, detail: "Duplex · 2 units · Facebook", property: "South Side duplex", nextStep: "Proposal follow-up" },
  { id: "p7", name: "Uma Shah", stage: "PMA Signed", value: 1000, days: 6, units: 4, detail: "Fourplex · 4 units · Reddit", property: "Old North fourplex", nextStep: "Await onboarding" },
  { id: "p8", name: "Erik Larsen", stage: "Onboarded", value: 750, days: 12, units: 3, detail: "Triplex · 3 units · Past buyer", property: "Hilltop triplex", nextStep: "Fee due within 30 days" },
  { id: "p9", name: "Helen Park", stage: "Fee Paid", value: 750, days: 9, units: 3, bookedIn: 0, detail: "Triplex · 3 units · Past client", property: "Merion Village triplex", nextStep: "Thank-you note" },
  { id: "p10", name: "Riley Cho", stage: "Not a Fit", value: null, days: 30, units: 8, detail: "Out of area · 8 units", property: "Out of area", nextStep: "Leave closed" },
  { id: "p11", name: "Noah Blake", stage: "Lost", value: 200, days: 40, units: 1, detail: "SFR · 1 unit · No response", property: "Linden SFR", nextStep: "Closed out" },
];

export function demoDeals(pipeline: PipelineId, now = Date.now()): RawDeal[] {
  const seeds = pipeline === "buyer" ? BUYERS : pipeline === "seller" ? SELLERS : REFERRALS;
  const kind = pipeline === "pm" ? "fee" : "price";
  const defaultType = pipeline === "buyer" ? "Buyer" : pipeline === "seller" ? "Seller (Listing)" : null;
  return seeds.map((seed) => {
    const deal = toDeal(seed, now, kind);
    return { ...deal, dealType: seed.dealType ?? defaultType };
  });
}

export function demoStageNames(pipeline: PipelineId): string[] {
  return [...DEMO_STAGES[pipeline]];
}

export function demoStageProperty(pipeline: PipelineId): string {
  if (pipeline === "buyer") return "Buyer Stage";
  if (pipeline === "seller") return "Seller Stage";
  return "Stage";
}

type ContactSeed = {
  id: string;
  title: string;
  funnelType: "Buyer" | "Seller" | null;
  stage: string;
  days: number;
  phone?: string;
  tier?: string;
  contactDays?: number;
  followIn?: number;
  property?: string;
  value?: number | null;
  gci?: number | null;
  bookedIn?: number;
  checklist?: ChecklistItem[];
  nextStep?: string;
  contactTypes?: string[];
  buyerOrSeller?: string[];
};

const CONTACTS: ContactSeed[] = [
  { id: "c1", title: "Alvarez, Maria", funnelType: "Buyer", stage: "1. New Lead", days: 2, phone: "614-555-0101", tier: "A", contactDays: 2, followIn: 3, nextStep: "Intro call" },
  { id: "c2", title: "Brooks, Tom", funnelType: "Buyer", stage: "2. Contacted", days: 25, phone: "614-555-0102", tier: "B", nextStep: "Re-engage" },
  { id: "c3", title: "Chen, Lily", funnelType: "Buyer", stage: "7. Active Search", days: 27, phone: "614-555-0103", tier: "A", nextStep: "Refresh buy box" },
  {
    id: "c4",
    title: "Haddad, Nora",
    funnelType: "Buyer",
    stage: "10. Inspection / Due Diligence",
    days: 4,
    phone: "614-555-0104",
    tier: "A",
    contactDays: 1,
    property: "Linden duplex",
    value: 235000,
    gci: 5875,
    nextStep: "Inspection response Friday",
    checklist: [
      { id: "inspection", due: "-1", done: false },
      { id: "appraisal", due: "5", done: false },
      { id: "financing", due: "12", done: false },
      { id: "title", due: null, done: false },
      { id: "walkthrough", due: "16", done: false },
      { id: "closing", due: "18", done: false },
    ],
  },
  { id: "c5", title: "Larsen, Erik", funnelType: "Buyer", stage: "13. Closed", days: 3, tier: "A", property: "Hilltop triplex", value: 330000, gci: 8250, bookedIn: 0 },
  { id: "c6", title: "Patel, Priya", funnelType: "Buyer", stage: "", days: 4, phone: "614-555-0106", tier: "B", nextStep: "Pick a stage" },
  { id: "c7", title: "Novak, Jordan", funnelType: null, stage: "", days: 3, phone: "614-555-0107", tier: "A" },
  { id: "c8", title: "Ruiz, Elena", funnelType: null, stage: "", days: 12, phone: "614-555-0108", tier: "B" },
  { id: "c9", title: "Price, Hannah", funnelType: "Seller", stage: "1. New Seller Lead", days: 3, phone: "614-555-0109", tier: "A", nextStep: "Call back" },
  { id: "c10", title: "Fontaine, Claire", funnelType: "Seller", stage: "10b. Showings / Feedback", days: 23, phone: "614-555-0110", tier: "A", property: "Italian Village fourplex", value: 699000, nextStep: "Price review" },
  {
    id: "c11",
    title: "Walsh, Henry",
    funnelType: "Seller",
    stage: "12. Under Contract (Seller)",
    days: 5,
    phone: "614-555-0111",
    tier: "A",
    property: "Reynoldsburg SFR",
    value: 245000,
    gci: 6125,
    nextStep: "Appraisal ordered",
    checklist: [
      { id: "inspection", due: "-10", done: true },
      { id: "appraisal", due: "2", done: false },
      { id: "financing", due: "3", done: false },
      { id: "title", due: "-2", done: true },
      { id: "walkthrough", due: "18", done: false },
      { id: "closing", due: "21", done: false },
    ],
  },
  { id: "c12", title: "Moreno, Iris", funnelType: "Seller", stage: "16. Closed", days: 10, tier: "B", property: "Hilltop duplex", value: 215000, gci: 5375, bookedIn: -20 },
  { id: "c13", title: "Dunn, Marcus", funnelType: "Seller", stage: "", days: 8, phone: "614-555-0113", tier: "B" },
  { id: "c14", title: "Ng, Pat", funnelType: null, stage: "", days: 6, contactTypes: ["CPA"] },
  { id: "c15", title: "Okoye, Imani", funnelType: null, stage: "", days: 2, phone: "614-555-0115", contactTypes: ["Investor Buyer"], buyerOrSeller: ["Buyer"] },
  { id: "c16", title: "Shah, Lena", funnelType: null, stage: "", days: 9, contactTypes: ["CPA", "Investor Buyer"] },
];

export function sampleContacts(now = Date.now()): RawDeal[] {
  return CONTACTS.map((seed) => ({
    id: seed.id,
    name: formatPersonName(seed.title),
    stage: seed.stage,
    value: seed.value ?? null,
    gci: seed.gci ?? null,
    probability: null,
    detail: [seed.tier ? `Tier ${seed.tier}` : null, seed.property ?? null].filter(Boolean).join(" · "),
    clients: formatPersonName(seed.title),
    property: seed.property ?? null,
    closingDate: null,
    listDate: null,
    nextStep: seed.nextStep ?? null,
    dealType: seed.funnelType,
    notionUrl: null,
    editedAt: new Date(now - seed.days * 86_400_000).toISOString(),
    lastContactAt: seed.contactDays === undefined ? null : new Date(now - seed.contactDays * 86_400_000).toISOString(),
    phone: seed.phone ?? null,
    tier: seed.tier ?? null,
    nextFollowUp: seed.followIn === undefined ? null : isoDate(seed.followIn, now),
    checklist: seed.checklist?.map((item) => ({
      ...item,
      due: item.due === null ? null : shiftDay(calendarDay(now), Number(item.due)),
    })) ?? null,
    portalToken: null,
    bookedOn: seed.bookedIn === undefined ? null : isoDate(seed.bookedIn, now),
    unsorted: seed.funnelType === null,
    contactTypes: seed.contactTypes ?? [],
    buyerOrSeller: seed.buyerOrSeller ?? [],
    suggestedType: seed.funnelType === null ? inferSuggestedType(seed.contactTypes, seed.buyerOrSeller) : null,
  }));
}

export function contactsForTab(contacts: RawDeal[], pipeline: "buyer" | "seller"): RawDeal[] {
  return contacts.filter((contact) => {
    if (hiddenByContactTypes(contact.contactTypes)) return false;
    if (pipeline === "buyer") return contact.dealType === "Buyer" || contact.unsorted;
    return contact.dealType === "Seller";
  });
}
