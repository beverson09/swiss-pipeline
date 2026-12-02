import { parseChecklist } from "./checklist";
import type { RawDeal } from "./types";

export type NotionOption = { id: string; name: string };

export type NotionProperty = {
  name: string;
  id: string;
  type: string;
  options: NotionOption[];
};

export type NotionSchema = {
  properties: NotionProperty[];
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSchema(raw: unknown): NotionSchema {
  const root = isRecord(raw) ? raw : {};
  const bag = isRecord(root.properties) ? root.properties : {};
  const properties: NotionProperty[] = [];
  for (const [key, value] of Object.entries(bag)) {
    const prop = isRecord(value) ? value : {};
    const type = typeof prop.type === "string" ? prop.type : "unknown";
    properties.push({
      name: typeof prop.name === "string" ? prop.name : key,
      id: typeof prop.id === "string" ? prop.id : key,
      type,
      options: readOptions(prop, type),
    });
  }
  return { properties };
}

export function findProperty(schema: NotionSchema, wanted: string): NotionProperty | undefined {
  const exact = schema.properties.find((property) => property.name === wanted);
  if (exact) return exact;
  const lowered = wanted.toLowerCase();
  return schema.properties.find((property) => property.name.toLowerCase() === lowered);
}

export function findTitle(schema: NotionSchema): NotionProperty | undefined {
  return schema.properties.find((property) => property.type === "title");
}

export function stageWriteBody(
  propertyName: string,
  propertyType: string,
  stageName: string,
): Record<string, unknown> {
  if (propertyType === "status") {
    return { [propertyName]: { status: { name: stageName } } };
  }
  if (propertyType === "select") {
    return { [propertyName]: { select: { name: stageName } } };
  }
  throw new Error(
    `${propertyName} is a ${propertyType} field. Stage updates work for status and select fields.`,
  );
}

export type NotionFilter =
  | { property: string; status: { equals: string } }
  | { property: string; status: { is_empty: true } }
  | { property: string; select: { equals: string } }
  | { property: string; select: { is_empty: true } }
  | { property: string; multi_select: { contains: string } }
  | { property: string; rich_text: { equals: string } }
  | { property: string; title: { equals: string } }
  | { property: string; relation: { contains: string } }
  | { or: NotionFilter[] };

export function equalsFilter(propertyName: string, propertyType: string, value: string): NotionFilter {
  if (propertyType === "status") return { property: propertyName, status: { equals: value } };
  if (propertyType === "select") return { property: propertyName, select: { equals: value } };
  if (propertyType === "multi_select") return { property: propertyName, multi_select: { contains: value } };
  if (propertyType === "rich_text") return { property: propertyName, rich_text: { equals: value } };
  if (propertyType === "title") return { property: propertyName, title: { equals: value } };
  throw new Error(`${propertyName} is a ${propertyType} field, which this app cannot filter on.`);
}

export function anyOfFilter(propertyName: string, propertyType: string, values: string[]): NotionFilter {
  const clauses = values.map((value) => equalsFilter(propertyName, propertyType, value));
  if (clauses.length === 1) return clauses[0]!;
  return { or: clauses };
}

export function asPercent(value: number | null): number | null {
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  if (value <= 1) return Math.round(value * 1000) / 10;
  return Math.round(value * 10) / 10;
}

export function readText(prop: unknown): string {
  if (!isRecord(prop) || typeof prop.type !== "string") return "";
  switch (prop.type) {
    case "title":
      return plain(prop.title);
    case "rich_text":
      return plain(prop.rich_text);
    case "select":
      return nameOf(prop.select);
    case "status":
      return nameOf(prop.status);
    case "multi_select":
      return Array.isArray(prop.multi_select)
        ? prop.multi_select.map((item) => nameOf(item)).filter(Boolean).join(", ")
        : "";
    case "people":
      return Array.isArray(prop.people)
        ? prop.people
            .map((person) => (isRecord(person) && typeof person.name === "string" ? person.name : ""))
            .filter(Boolean)
            .join(", ")
        : "";
    case "email":
      return typeof prop.email === "string" ? prop.email : "";
    case "phone_number":
      return typeof prop.phone_number === "string" ? prop.phone_number : "";
    case "url":
      return typeof prop.url === "string" ? prop.url : "";
    case "formula":
      return formulaText(prop.formula);
    case "rollup":
      return formulaText(prop.rollup);
    case "unique_id": {
      if (!isRecord(prop.unique_id)) return "";
      const prefix = typeof prop.unique_id.prefix === "string" && prop.unique_id.prefix ? `${prop.unique_id.prefix}-` : "";
      return typeof prop.unique_id.number === "number" ? `${prefix}${prop.unique_id.number}` : "";
    }
    case "checkbox":
      return prop.checkbox === true ? "Yes" : "";
    default:
      return "";
  }
}

export function readMulti(prop: unknown): string[] {
  if (!isRecord(prop)) return [];
  if (prop.type === "multi_select" && Array.isArray(prop.multi_select)) {
    return prop.multi_select
      .map((item) => (isRecord(item) && typeof item.name === "string" ? item.name.trim() : ""))
      .filter(Boolean);
  }
  if (prop.type === "select" && isRecord(prop.select) && typeof prop.select.name === "string" && prop.select.name.trim()) {
    return [prop.select.name.trim()];
  }
  if (prop.type === "status" && isRecord(prop.status) && typeof prop.status.name === "string" && prop.status.name.trim()) {
    return [prop.status.name.trim()];
  }
  return [];
}

export function readCheckbox(prop: unknown): boolean {
  return isRecord(prop) && prop.type === "checkbox" && prop.checkbox === true;
}

export function readNumber(prop: unknown): number | null {
  if (!isRecord(prop)) return null;
  if (prop.type === "number") return typeof prop.number === "number" ? prop.number : null;
  if (prop.type === "formula" || prop.type === "rollup") {
    const bag = prop.type === "formula" ? prop.formula : prop.rollup;
    if (!isRecord(bag)) return null;
    if (bag.type === "number") return typeof bag.number === "number" ? bag.number : null;
    if (bag.type === "string" && typeof bag.string === "string") {
      const parsed = Number(bag.string.replace(/[$,%\s]/g, ""));
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

export function readDate(prop: unknown): string | null {
  if (!isRecord(prop)) return null;
  if (prop.type === "date" && isRecord(prop.date) && typeof prop.date.start === "string") return prop.date.start;
  if (prop.type === "created_time" && typeof prop.created_time === "string") return prop.created_time;
  if (prop.type === "last_edited_time" && typeof prop.last_edited_time === "string") return prop.last_edited_time;
  if (prop.type === "formula" || prop.type === "rollup") {
    const bag = prop.type === "formula" ? prop.formula : prop.rollup;
    if (!isRecord(bag)) return null;
    if (bag.type === "date" && isRecord(bag.date) && typeof bag.date.start === "string") return bag.date.start;
    if (bag.type === "string" && typeof bag.string === "string" && /^\d{4}-\d{2}-\d{2}/.test(bag.string)) {
      return bag.string.slice(0, 10);
    }
  }
  return null;
}

export function relationIds(prop: unknown): string[] {
  if (!isRecord(prop) || prop.type !== "relation" || !Array.isArray(prop.relation)) return [];
  return prop.relation
    .map((item) => (isRecord(item) && typeof item.id === "string" ? item.id : ""))
    .filter(Boolean);
}

/** Next start_cursor, or undefined when the query is finished or the cursor repeats. */
export function nextPageCursor(
  payload: { has_more?: unknown; next_cursor?: unknown },
  previous?: string,
): string | undefined {
  const next = payload.has_more === true && typeof payload.next_cursor === "string" ? payload.next_cursor : "";
  if (!next || next === previous) return undefined;
  return next;
}

export function normalizeDataSourceId(raw: string): string {
  let id = raw.trim().replace(/^collection:\/\//, "").replace(/[{}]/g, "");
  if (/^[0-9a-fA-F]{32}$/.test(id)) {
    id = `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
  }
  return id;
}

export type DealFields = {
  name?: NotionProperty;
  title?: NotionProperty;
  stage: NotionProperty;
  value?: NotionProperty;
  gci?: NotionProperty;
  probability?: NotionProperty;
  clients?: NotionProperty;
  property?: NotionProperty;
  closing?: NotionProperty;
  listDate?: NotionProperty;
  next?: NotionProperty;
  dealType?: NotionProperty;
  lastContact?: NotionProperty;
  checklist?: NotionProperty;
  portalToken?: NotionProperty;
  units?: NotionProperty;
  phone?: NotionProperty;
  tier?: NotionProperty;
  leadStatus?: NotionProperty;
  nextFollowUp?: NotionProperty;
  daysSinceContact?: NotionProperty;
  contactType?: NotionProperty;
  buyerOrSeller?: NotionProperty;
  extras?: NotionProperty[];
};

export function collectRelationIds(page: unknown, fields: Array<NotionProperty | undefined>): string[] {
  if (!isRecord(page) || !isRecord(page.properties)) return [];
  const ids: string[] = [];
  for (const field of fields) {
    if (!field) continue;
    ids.push(...relationIds(page.properties[field.name]));
  }
  return ids;
}

export function parseDeal(
  page: unknown,
  fields: DealFields,
  lookup: (id: string) => string | undefined,
): RawDeal | null {
  if (!isRecord(page) || page.object !== "page" || page.in_trash === true || page.archived === true) return null;
  if (typeof page.id !== "string") return null;
  const props = isRecord(page.properties) ? page.properties : {};
  const readField = (field?: NotionProperty) => (field ? displayValue(props[field.name], lookup) : "");
  const name = readField(fields.name) || readField(fields.title) || "Untitled";
  const stageText = fields.stage ? readText(props[fields.stage.name]) : "";
  const detailParts = [
    readField(fields.property),
    readField(fields.clients),
    ...(fields.extras ?? []).map((field) => readField(field)),
  ];
  return {
    id: page.id,
    name,
    stage: stageText,
    value: fields.value ? readNumber(props[fields.value.name]) : null,
    gci: fields.gci ? readNumber(props[fields.gci.name]) : null,
    probability: fields.probability ? asPercent(readNumber(props[fields.probability.name])) : null,
    detail: joinParts(detailParts),
    clients: readField(fields.clients) || null,
    property: readField(fields.property) || null,
    closingDate: fields.closing ? readDate(props[fields.closing.name]) : null,
    listDate: fields.listDate ? readDate(props[fields.listDate.name]) : null,
    nextStep: readField(fields.next) || null,
    dealType: readField(fields.dealType) || null,
    notionUrl: typeof page.url === "string" ? page.url : null,
    editedAt: typeof page.last_edited_time === "string" ? page.last_edited_time : new Date(0).toISOString(),
    units: fields.units ? readNumber(props[fields.units.name]) : null,
    checklist: fields.checklist ? parseChecklist(readText(props[fields.checklist.name])) : null,
    portalToken: fields.portalToken ? readText(props[fields.portalToken.name]) || null : null,
    phone: fields.phone ? readText(props[fields.phone.name]) || null : null,
    tier: fields.tier ? readText(props[fields.tier.name]) || null : null,
    leadStatus: fields.leadStatus ? readText(props[fields.leadStatus.name]) || null : null,
    nextFollowUp: fields.nextFollowUp ? readDate(props[fields.nextFollowUp.name]) : null,
    lastContactAt: contactMoment(fields, props),
    contactTypes: fields.contactType ? readMulti(props[fields.contactType.name]) : [],
    buyerOrSeller: fields.buyerOrSeller ? readMulti(props[fields.buyerOrSeller.name]) : [],
  };
}

function contactMoment(fields: DealFields, props: Record<string, unknown>): string | null {
  const dated = fields.lastContact ? readDate(props[fields.lastContact.name]) : null;
  if (dated) return dated;
  if (!fields.daysSinceContact) return null;
  const days = readNumber(props[fields.daysSinceContact.name]);
  if (days == null || days < 0) return null;
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export function clearSelect(propertyName: string): Record<string, unknown> {
  return { [propertyName]: { select: null } };
}

export function richTextWrite(propertyName: string, content: string): Record<string, unknown> {
  return {
    [propertyName]: {
      rich_text: [{ type: "text", text: { content: content.slice(0, 1900) } }],
    },
  };
}

export function pageTitle(page: unknown): string | null {
  if (!isRecord(page) || !isRecord(page.properties)) return null;
  for (const value of Object.values(page.properties)) {
    if (isRecord(value) && value.type === "title") {
      const text = readText(value);
      return text || null;
    }
  }
  return null;
}

export function pageParentDataSourceId(page: unknown): string | null {
  if (!isRecord(page) || !isRecord(page.parent)) return null;
  return typeof page.parent.data_source_id === "string" ? page.parent.data_source_id : null;
}

function displayValue(prop: unknown, lookup: (id: string) => string | undefined): string {
  if (isRecord(prop) && prop.type === "relation") {
    const names = relationIds(prop)
      .map((id) => lookup(id))
      .filter((name): name is string => Boolean(name));
    const suffix = prop.has_more === true && names.length > 0 ? " +" : "";
    return names.length > 0 ? `${names.join(", ")}${suffix}` : "";
  }
  return readText(prop);
}

function joinParts(parts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.join(" · ");
}

function readOptions(prop: Record<string, unknown>, type: string): NotionOption[] {
  const bag = type === "status" || type === "select" || type === "multi_select" ? prop[type] : null;
  if (!isRecord(bag) || !Array.isArray(bag.options)) return [];
  return bag.options
    .map((option) => {
      if (!isRecord(option) || typeof option.name !== "string" || !option.name.trim()) return null;
      return { id: typeof option.id === "string" ? option.id : option.name, name: option.name };
    })
    .filter((option): option is NotionOption => option !== null);
}

function plain(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((item) => (isRecord(item) && typeof item.plain_text === "string" ? item.plain_text : ""))
    .join("")
    .trim();
}

function nameOf(value: unknown): string {
  return isRecord(value) && typeof value.name === "string" ? value.name : "";
}

function formulaText(value: unknown): string {
  if (!isRecord(value)) return "";
  if (value.type === "string" && typeof value.string === "string") return value.string;
  if (value.type === "number" && typeof value.number === "number") return String(value.number);
  return "";
}
