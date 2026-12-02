import { daysInMonth } from "./calendar";
import type { NotionProperty, NotionSchema } from "./notion-map";

export type FieldKind = "title" | "text" | "date" | "phone" | "email" | "checkbox" | "select" | "status" | "multi" | "number";

export type FieldDef = {
  id: string;
  label: string;
  env: string;
  fallback: string;
  kind: FieldKind;
  occasion?: string;
};

export const PROFILE_FIELDS: FieldDef[] = [
  { id: "name", label: "Name", env: "NAME_PROP", fallback: "Name", kind: "title" },
  { id: "firstName", label: "First Name", env: "FIRST_NAME_PROP", fallback: "First Name", kind: "text" },
  { id: "lastName", label: "Last Name", env: "LAST_NAME_PROP", fallback: "Last Name", kind: "text" },
  { id: "preferredName", label: "Preferred Name", env: "PREFERRED_NAME_PROP", fallback: "Preferred Name", kind: "text" },
  { id: "phone", label: "Mobile Phone", env: "PHONE_PROP", fallback: "Mobile Phone", kind: "phone" },
  { id: "altPhone", label: "Alt Phone", env: "ALT_PHONE_PROP", fallback: "Alt Phone", kind: "phone" },
  { id: "email", label: "Primary Email", env: "EMAIL_PROP", fallback: "Primary Email", kind: "email" },
  { id: "altEmail", label: "Alt Email", env: "ALT_EMAIL_PROP", fallback: "Alt Email", kind: "email" },
  { id: "birthday", label: "Birthday", env: "BIRTHDAY_PROP", fallback: "Birthday", kind: "date", occasion: "Birthday" },
  { id: "weddingAnniversary", label: "Wedding Anniversary", env: "WEDDING_ANNIVERSARY_PROP", fallback: "Wedding Anniversary", kind: "date", occasion: "Wedding anniversary" },
  { id: "spouseName", label: "Spouse / Partner Name", env: "SPOUSE_NAME_PROP", fallback: "Spouse / Partner Name", kind: "text" },
  { id: "spouseBirthday", label: "Spouse / Partner Birthday", env: "SPOUSE_BIRTHDAY_PROP", fallback: "Spouse / Partner Birthday", kind: "date", occasion: "Spouse birthday" },
  { id: "spouseContact", label: "Spouse / Partner Contact", env: "SPOUSE_CONTACT_PROP", fallback: "Spouse / Partner Contact", kind: "text" },
  { id: "kids", label: "Kids (Names & Ages)", env: "KIDS_PROP", fallback: "Kids (Names & Ages)", kind: "text" },
  { id: "kid1Birthday", label: "Kid 1 Birthday", env: "KID_1_BIRTHDAY_PROP", fallback: "Kid 1 Birthday", kind: "date", occasion: "Kid birthday" },
  { id: "kid2Birthday", label: "Kid 2 Birthday", env: "KID_2_BIRTHDAY_PROP", fallback: "Kid 2 Birthday", kind: "date", occasion: "Kid birthday" },
  { id: "kid3Birthday", label: "Kid 3 Birthday", env: "KID_3_BIRTHDAY_PROP", fallback: "Kid 3 Birthday", kind: "date", occasion: "Kid birthday" },
  { id: "pets", label: "Pets (Name & Type)", env: "PETS_PROP", fallback: "Pets (Name & Type)", kind: "text" },
  { id: "hobbies", label: "Hobbies / Interests", env: "HOBBIES_PROP", fallback: "Hobbies / Interests", kind: "text" },
  { id: "gifts", label: "Gift Preferences / Avoid", env: "GIFT_PREFERENCES_PROP", fallback: "Gift Preferences / Avoid", kind: "text" },
  { id: "restaurant", label: "Favorite Restaurant / Coffee", env: "FAVORITE_RESTAURANT_PROP", fallback: "Favorite Restaurant / Coffee", kind: "text" },
  { id: "personalNotes", label: "Personal Notes", env: "PERSONAL_NOTES_PROP", fallback: "Personal Notes", kind: "text" },
  { id: "occupation", label: "Occupation", env: "OCCUPATION_PROP", fallback: "Occupation", kind: "text" },
  { id: "employer", label: "Employer", env: "EMPLOYER_PROP", fallback: "Employer", kind: "text" },
  { id: "company", label: "Company / LLC", env: "COMPANY_PROP", fallback: "Company / LLC", kind: "text" },
  { id: "city", label: "City", env: "CITY_PROP", fallback: "City", kind: "text" },
  { id: "mailingAddress", label: "Mailing Address", env: "MAILING_ADDRESS_PROP", fallback: "Mailing Address", kind: "text" },
  { id: "leadSource", label: "Lead Source", env: "LEAD_SOURCE_PROP", fallback: "Lead Source", kind: "select" },
  { id: "referredBy", label: "Referred By", env: "REFERRED_BY_PROP", fallback: "Referred By", kind: "text" },
  { id: "tier", label: "Relationship Tier", env: "TIER_PROP", fallback: "Relationship Tier", kind: "select" },
  { id: "leadStatus", label: "Lead Status", env: "LEAD_STATUS_PROP", fallback: "Lead Status", kind: "status" },
  { id: "cadence", label: "Cadence (days)", env: "CADENCE_PROP", fallback: "Cadence (days)", kind: "number" },
  { id: "nextFollowUp", label: "Next Follow-Up Date", env: "NEXT_FOLLOW_UP_PROP", fallback: "Next Follow-Up Date", kind: "date" },
  { id: "lastContact", label: "Last Contact Date", env: "LAST_CONTACT_PROP", fallback: "Last Contact Date", kind: "date" },
  { id: "homeAnniversary", label: "Home-Purchase Anniversary", env: "HOME_ANNIVERSARY_PROP", fallback: "Home-Purchase Anniversary", kind: "date", occasion: "Home-purchase anniversary" },
  { id: "doNotEmail", label: "Do Not Email", env: "DO_NOT_EMAIL_PROP", fallback: "Do Not Email", kind: "checkbox" },
  { id: "doNotText", label: "Do Not Text", env: "DO_NOT_TEXT_PROP", fallback: "Do Not Text", kind: "checkbox" },
  { id: "preferredMethod", label: "Preferred Contact Method", env: "PREFERRED_CONTACT_PROP", fallback: "Preferred Contact Method", kind: "select" },
  { id: "bestTime", label: "Best Time to Reach", env: "BEST_TIME_PROP", fallback: "Best Time to Reach", kind: "text" },
  { id: "tags", label: "Tags", env: "TAGS_PROP", fallback: "Tags", kind: "multi" },
  { id: "contactType", label: "Contact Type", env: "CONTACT_TYPE_PROP", fallback: "Contact Type", kind: "multi" },
];

export type ProfileField = {
  id: string;
  label: string;
  kind: FieldKind;
  value: string;
  options: string[];
  missing: boolean;
};

export type ContactProfile = {
  id: string;
  name: string;
  notionUrl: string | null;
  stage: string;
  funnelType: string | null;
  portalToken: string | null;
  fields: ProfileField[];
  warnings: string[];
};

export type Occasion = {
  contactId: string;
  name: string;
  label: string;
  date: string;
  daysUntil: number;
};

export type DirectoryRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  tier: string;
  leadStatus: string;
  contactTypes: string[];
  funnelType: string | null;
  nextFollowUp: string;
  overdue: boolean;
  city: string;
};

const EDITABLE = new Set(PROFILE_FIELDS.map((field) => field.id));

export function fieldDef(id: string): FieldDef | undefined {
  return PROFILE_FIELDS.find((field) => field.id === id);
}

export function propertyName(field: FieldDef, env: Record<string, string | undefined> = process.env): string {
  const value = env[field.env];
  return typeof value === "string" && value.trim() ? value.trim() : field.fallback;
}

export function fieldValue(profile: ContactProfile, id: string): string {
  return profile.fields.find((field) => field.id === id)?.value ?? "";
}

export function greetingName(profile: ContactProfile): string {
  const preferred = fieldValue(profile, "preferredName").trim();
  if (preferred) return preferred;
  const first = fieldValue(profile, "firstName").trim();
  if (first) return first;
  const word = profile.name.trim().split(/\s+/)[0];
  return word || "there";
}

export function checked(value: string): boolean {
  const name = value.trim().toLowerCase();
  return name === "yes" || name === "true" || name === "on";
}

export function monthDay(iso: string | null | undefined): { month: number; day: number; year: number | null } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { month, day, year: Number(match[1]) };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function clampDate(year: number, month: number, day: number): string {
  const last = daysInMonth(year, month);
  return `${year}-${pad(month)}-${pad(Math.min(day, last))}`;
}

export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

/** Next birthday or anniversary on or after today. The year stored on the date is ignored. */
export function nextAnnual(iso: string | null | undefined, today: string): { date: string; daysUntil: number } | null {
  const parts = monthDay(iso);
  const todayParts = monthDay(today);
  if (!parts || !todayParts?.year) return null;
  let date = clampDate(todayParts.year, parts.month, parts.day);
  if (date < today) date = clampDate(todayParts.year + 1, parts.month, parts.day);
  return { date, daysUntil: daysBetween(today, date) };
}

export function upcomingOccasions(profiles: ContactProfile[], today: string, withinDays = 30): Occasion[] {
  const occasions: Occasion[] = [];
  for (const profile of profiles) {
    for (const field of PROFILE_FIELDS) {
      if (!field.occasion) continue;
      const next = nextAnnual(fieldValue(profile, field.id), today);
      if (!next || next.daysUntil < 0 || next.daysUntil > withinDays) continue;
      occasions.push({
        contactId: profile.id,
        name: profile.name,
        label: field.occasion === "Kid birthday" ? field.label : field.occasion,
        date: next.date,
        daysUntil: next.daysUntil,
      });
    }
  }
  return occasions.sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name));
}

export function isOverdueFollowUp(value: string, today: string): boolean {
  const day = monthDay(value);
  if (!day) return false;
  return value.slice(0, 10) <= today;
}

export function directoryRow(profile: ContactProfile, today: string): DirectoryRow {
  const types = splitMulti(fieldValue(profile, "contactType"));
  return {
    id: profile.id,
    name: profile.name,
    phone: fieldValue(profile, "phone"),
    email: fieldValue(profile, "email"),
    tier: fieldValue(profile, "tier"),
    leadStatus: fieldValue(profile, "leadStatus"),
    contactTypes: types,
    funnelType: profile.funnelType,
    nextFollowUp: fieldValue(profile, "nextFollowUp").slice(0, 10),
    overdue: isOverdueFollowUp(fieldValue(profile, "nextFollowUp"), today),
    city: fieldValue(profile, "city"),
  };
}

export function filterDirectory(
  rows: DirectoryRow[],
  query: { q?: string; type?: string; tier?: string; leadStatus?: string; overdue?: boolean },
): DirectoryRow[] {
  const q = query.q?.trim().toLowerCase() ?? "";
  const type = query.type?.trim().toLowerCase() ?? "";
  const tier = query.tier?.trim().toLowerCase() ?? "";
  const status = query.leadStatus?.trim().toLowerCase() ?? "";
  return rows.filter((row) => {
    if (q) {
      const hay = [row.name, row.email, row.phone, row.city, row.tier, row.leadStatus, ...row.contactTypes].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (type) {
      const types = row.contactTypes.map((item) => item.toLowerCase());
      if (!types.includes(type) && row.funnelType?.toLowerCase() !== type) return false;
    }
    if (tier && row.tier.toLowerCase() !== tier) return false;
    if (status && row.leadStatus.toLowerCase() !== status) return false;
    if (query.overdue && !row.overdue) return false;
    return true;
  });
}

export function splitMulti(value: string): string[] {
  return value
    .split(/[|,]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function blankProfile(id: string, name: string): ContactProfile {
  return {
    id,
    name,
    notionUrl: null,
    stage: "",
    funnelType: null,
    portalToken: null,
    warnings: [],
    fields: PROFILE_FIELDS.map((field) => ({
      id: field.id,
      label: field.label,
      kind: field.kind,
      value: field.id === "name" ? name : "",
      options: [],
      missing: false,
    })),
  };
}

export function setField(profile: ContactProfile, id: string, value: string): void {
  const field = profile.fields.find((item) => item.id === id);
  if (field) field.value = value;
}

type WriteResult = { name: string; body: Record<string, unknown> } | { skip: string };

export function coerceProperty(property: NotionProperty, kind: FieldKind, raw: string | boolean | string[]): WriteResult {
  const type = property.type;
  if (type === "checkbox" || (kind === "checkbox" && type === "checkbox")) {
    const on = typeof raw === "boolean" ? raw : checked(String(raw));
    return { name: property.name, body: { checkbox: on } };
  }
  if (type === "multi_select" || kind === "multi") {
    if (type !== "multi_select") return { skip: `${property.name} is not a multi-select, so that answer was left off the row.` };
    const wanted = (Array.isArray(raw) ? raw : splitMulti(String(raw))).map((item) => item.trim()).filter(Boolean);
    const options = property.options.map((option) => option.name);
    const names = options.length
      ? wanted.filter((item) => options.some((option) => option.toLowerCase() === item.toLowerCase())).map((item) => options.find((option) => option.toLowerCase() === item.toLowerCase()) ?? item)
      : wanted;
    if (wanted.length > 0 && names.length === 0) {
      return { skip: `${property.name} has no matching options, so that answer was left off the row.` };
    }
    return { name: property.name, body: { multi_select: names.map((name) => ({ name })) } };
  }
  const text = Array.isArray(raw) ? raw.join(", ") : typeof raw === "boolean" ? (raw ? "Yes" : "") : raw.trim();
  if (type === "date" || (kind === "date" && type === "date")) {
    if (type !== "date") return richTextOrSkip(property, text);
    if (!text) return { name: property.name, body: { date: null } };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text.slice(0, 10))) {
      return { skip: `${property.name} needs a date, so "${text}" was left off the row.` };
    }
    return { name: property.name, body: { date: { start: text.slice(0, 10) } } };
  }
  if (type === "select" || type === "status") {
    if (!text) return { name: property.name, body: type === "status" ? { status: null } : { select: null } };
    const match = property.options.find((option) => option.name.toLowerCase() === text.toLowerCase());
    if (property.options.length > 0 && !match) {
      return { skip: `${property.name} has no "${text}" option, so it was left unchanged.` };
    }
    const name = match?.name ?? text;
    return { name: property.name, body: type === "status" ? { status: { name } } : { select: { name } } };
  }
  if (type === "phone_number") return { name: property.name, body: { phone_number: text || null } };
  if (type === "email") return { name: property.name, body: { email: text || null } };
  if (type === "url") return { name: property.name, body: { url: text || null } };
  if (type === "number") {
    if (!text) return { name: property.name, body: { number: null } };
    const parsed = Number(text.replace(/[$,\s]/g, ""));
    if (!Number.isFinite(parsed)) return { skip: `${property.name} needs a number, so it was left unchanged.` };
    return { name: property.name, body: { number: parsed } };
  }
  if (type === "title") {
    return { name: property.name, body: { title: rich(text || "Untitled") } };
  }
  if (type === "rich_text") {
    return { name: property.name, body: { rich_text: text ? rich(text) : [] } };
  }
  return { skip: `${property.name} is a ${type} field, so the app left it blank.` };
}

function richTextOrSkip(property: NotionProperty, text: string): WriteResult {
  if (property.type === "rich_text") return { name: property.name, body: { rich_text: text ? rich(text) : [] } };
  return { skip: `${property.name} is a ${property.type} field, so the app left it blank.` };
}

function rich(text: string): Array<{ type: "text"; text: { content: string } }> {
  return [{ type: "text", text: { content: text.slice(0, 1900) } }];
}

export function buildWrites(
  schema: NotionSchema,
  changes: Record<string, string>,
  env: Record<string, string | undefined> = process.env,
): { properties: Record<string, unknown>; warnings: string[] } {
  const properties: Record<string, unknown> = {};
  const warnings: string[] = [];
  for (const [id, value] of Object.entries(changes)) {
    if (!EDITABLE.has(id)) continue;
    const def = fieldDef(id);
    if (!def) continue;
    const property = schema.properties.find((item) => item.name.toLowerCase() === propertyName(def, env).toLowerCase());
    if (!property) {
      warnings.push(`Contacts has no "${propertyName(def, env)}" property, so ${def.label} was not saved.`);
      continue;
    }
    const result = coerceProperty(property, def.kind, value);
    if ("skip" in result) warnings.push(result.skip);
    else properties[result.name] = result.body;
  }
  return { properties, warnings };
}
