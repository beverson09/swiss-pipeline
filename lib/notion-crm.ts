import { contactPropertyNames } from "./config";
import { contactsDataSourceId, formatPersonName } from "./contacts";
import { PipelineError, unsharedDatabase } from "./errors";
import { intakeBlocks, mapIntakeAnswers, type IntakeKind } from "./intake";
import {
  findProperty,
  findTitle,
  isRecord,
  normalizeDataSourceId,
  readCheckbox,
  readDate,
  readMulti,
  readNumber,
  readText,
  relationIds,
  type NotionProperty,
  type NotionSchema,
} from "./notion-map";
import { getSchema, notionFetch, queryAll } from "./notion";
import {
  PROFILE_FIELDS,
  blankProfile,
  buildWrites,
  propertyName,
  setField,
  type ContactProfile,
  type FieldKind,
} from "./profile";
import { touchpointPropertyNames, type Touchpoint } from "./touchpoints";

export function touchpointsDataSourceId(env: Record<string, string | undefined> = process.env): string {
  return env.TOUCHPOINTS_DATASOURCE_ID?.trim() || "9e2e9db9-b60c-4357-a6d5-88e3c5269271";
}

export function intakeDataSourceId(env: Record<string, string | undefined> = process.env): string {
  return env.INTAKE_DATASOURCE_ID?.trim() || "f482c7d8-b6bc-48ee-aa9a-2819e5a8414d";
}

export async function listLiveProfiles(): Promise<{ profiles: ContactProfile[]; warnings: string[] }> {
  const schema = await getSchema(contactsDataSourceId());
  const warnings = missingWarnings(schema);
  const names = presentNames(schema);
  const pages = await queryAll(contactsDataSourceId(), null, names);
  const profiles = pages.flatMap((page) => {
    const profile = profileFromPage(page, schema);
    return profile ? [profile] : [];
  });
  return { profiles, warnings };
}

export async function liveProfile(id: string): Promise<ContactProfile> {
  const schema = await getSchema(contactsDataSourceId());
  const page = await notionFetch(`/pages/${encodeURIComponent(id)}`);
  const profile = profileFromPage(page, schema);
  if (!profile) throw new PipelineError("That contact is not in Contacts.", 404);
  profile.warnings = missingWarnings(schema);
  return profile;
}

export async function patchLiveProfile(id: string, changes: Record<string, string>): Promise<{ warnings: string[] }> {
  const schema = await getSchema(contactsDataSourceId());
  const { properties, warnings } = buildWrites(schema, changes);
  if (Object.keys(properties).length > 0) {
    await notionFetch(`/pages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ properties }),
    });
  }
  return { warnings };
}

export async function createLiveContact(input: {
  last: string;
  first: string;
  phone: string;
  email: string;
  type: "Buyer" | "Seller";
  source: string;
}): Promise<ContactProfile> {
  const schema = await getSchema(contactsDataSourceId());
  const stored = `${input.last.trim()}, ${input.first.trim()}`;
  const contactType = input.type === "Buyer" ? "Investor Buyer" : "Seller";
  const { properties, warnings } = buildWrites(schema, {
    name: stored,
    firstName: input.first.trim(),
    lastName: input.last.trim(),
    phone: input.phone,
    email: input.email,
    leadSource: input.source,
    leadStatus: "New Lead",
    contactType,
  });
  const names = contactPropertyNames();
  const funnel = findProperty(schema, names.funnelType);
  if (funnel && (funnel.type === "select" || funnel.type === "status")) {
    const body = funnel.type === "status" ? { status: { name: input.type } } : { select: { name: input.type } };
    const allowed = funnel.options.length === 0 || funnel.options.some((option) => option.name.toLowerCase() === input.type.toLowerCase());
    if (allowed) properties[funnel.name] = body;
    else warnings.push(`${funnel.name} has no "${input.type}" option, so the funnel type was left blank.`);
  }
  const side = findProperty(schema, names.buyerOrSeller);
  if (side?.type === "multi_select") {
    const allowed = side.options.length === 0 || side.options.some((option) => option.name.toLowerCase() === input.type.toLowerCase());
    if (allowed) properties[side.name] = { multi_select: [{ name: input.type }] };
  }
  if (!findTitle(schema) || !properties[findTitle(schema)?.name ?? ""]) {
    throw new PipelineError("Contacts has no title property, so the new person was not created.");
  }
  const created = await notionFetch("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { type: "data_source_id", data_source_id: normalizeDataSourceId(contactsDataSourceId()) },
      properties,
    }),
  });
  const profile = profileFromPage(created, schema);
  if (!profile) throw new PipelineError("Notion created the contact, but the app could not read it back.", 502);
  profile.warnings = warnings;
  return profile;
}

export async function liveTouchpoints(contactId: string): Promise<{ touchpoints: Touchpoint[]; warning?: string }> {
  try {
    const schema = await readSharedSchema(touchpointsDataSourceId());
    const names = touchpointPropertyNames();
    const contact = findProperty(schema, names.contact);
    const title = findTitle(schema);
    const wanted = [contact, title, findProperty(schema, names.date), findProperty(schema, names.direction), findProperty(schema, names.outcome), findProperty(schema, names.nextStep), findProperty(schema, names.nextFollowUp), findProperty(schema, names.tidbit), findProperty(schema, names.gmail)].filter((item): item is NotionProperty => Boolean(item));
    let pages: unknown[] = [];
    if (contact?.type === "relation") {
      try {
        pages = await queryAll(touchpointsDataSourceId(), { property: contact.name, relation: { contains: contactId } }, wanted.map((item) => item.name));
      } catch (error) {
        const shared = unsharedDatabase(error);
        if (shared) throw shared;
        pages = await queryAll(touchpointsDataSourceId(), null, wanted.map((item) => item.name));
        pages = pages.filter((page) => linkedTo(page, contact.name, contactId));
      }
    } else {
      return { touchpoints: [], warning: `Touchpoints has no "${names.contact}" relation, so the timeline stays empty.` };
    }
    const touchpoints = pages.flatMap((page) => {
      const item = touchFromPage(page, schema, names, title);
      return item ? [item] : [];
    });
    touchpoints.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    return { touchpoints };
  } catch (error) {
    const shared = unsharedDatabase(error);
    if (shared) return { touchpoints: [], warning: shared.message };
    throw error;
  }
}

export async function createLiveTouchpoint(
  contactId: string,
  input: { date: string; direction: string; outcome: string; nextStep: string; nextFollowUp: string; tidbit: string },
): Promise<{ warning?: string }> {
  const schema = await readSharedSchema(touchpointsDataSourceId());
  const names = touchpointPropertyNames();
  const properties: Record<string, unknown> = {};
  const warnings: string[] = [];
  const title = findTitle(schema);
  if (title) properties[title.name] = { title: [{ type: "text", text: { content: `${input.direction} · ${input.outcome} · ${input.date}`.slice(0, 1900) } }] };
  assignIfPresent(schema, names.date, properties, warnings, { date: { start: input.date } });
  assignOption(schema, names.direction, properties, warnings, input.direction);
  assignOption(schema, names.outcome, properties, warnings, input.outcome);
  assignText(schema, names.nextStep, properties, input.nextStep);
  if (input.nextFollowUp) assignIfPresent(schema, names.nextFollowUp, properties, warnings, { date: { start: input.nextFollowUp } });
  assignText(schema, names.tidbit, properties, input.tidbit);
  const contact = findProperty(schema, names.contact);
  if (contact?.type !== "relation") {
    throw new PipelineError(`Touchpoints has no "${names.contact}" relation, so the touch was not logged.`);
  }
  properties[contact.name] = { relation: [{ id: contactId }] };
  await notionFetch("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { type: "data_source_id", data_source_id: normalizeDataSourceId(touchpointsDataSourceId()) },
      properties,
    }),
  });
  await patchLiveProfile(contactId, {
    lastContact: input.date,
    ...(input.nextFollowUp ? { nextFollowUp: input.nextFollowUp } : {}),
  });
  return { warning: warnings[0] };
}

export async function liveIntakeState(contactId: string): Promise<{ kinds: Array<"buyer" | "seller">; warning?: string }> {
  try {
    const schema = await readSharedSchema(intakeDataSourceId());
    const relation = intakeRelation(schema);
    if (!relation) return { kinds: [], warning: "The intake database has no Contact relation." };
    const title = findTitle(schema);
    const pages = await pagesForContact(intakeDataSourceId(), relation, contactId, title ? [title.name, relation.name] : [relation.name]);
    const kinds = pages.flatMap((page) => {
      const text = title && isRecord(page) && isRecord(page.properties) ? readText(page.properties[title.name]) : "";
      if (/seller intake/i.test(text)) return ["seller" as const];
      if (/buyer intake/i.test(text)) return ["buyer" as const];
      return [];
    });
    return { kinds: [...new Set(kinds)] };
  } catch (error) {
    const shared = unsharedDatabase(error);
    if (shared) return { kinds: [], warning: shared.message };
    throw error;
  }
}

export async function writeLiveIntake(
  contactId: string,
  contactName: string,
  kind: IntakeKind,
  answers: Record<string, string>,
  when: string,
): Promise<{ warnings: string[] }> {
  const warnings: string[] = [];
  await notionFetch(`/blocks/${encodeURIComponent(contactId)}/children`, {
    method: "PATCH",
    body: JSON.stringify({ children: intakeBlocks(kind, answers, when) }),
  });
  try {
    const schema = await readSharedSchema(intakeDataSourceId());
    const mapped = mapIntakeAnswers(schema, kind, answers, contactId, contactName);
    warnings.push(...mapped.warnings);
    const relation = intakeRelation(schema);
    const existing = relation ? await pagesForContact(intakeDataSourceId(), relation, contactId, [relation.name]) : [];
    const match = existing.find((page) => {
      const title = findTitle(schema);
      const text = title && isRecord(page) && isRecord(page.properties) ? readText(page.properties[title.name]) : "";
      return kind === "seller" ? /seller intake/i.test(text) : /buyer intake/i.test(text);
    }) ?? existing[0];
    if (isRecord(match) && typeof match.id === "string") {
      await notionFetch(`/pages/${encodeURIComponent(match.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ properties: mapped.properties }),
      });
    } else {
      await notionFetch("/pages", {
        method: "POST",
        body: JSON.stringify({
          parent: { type: "data_source_id", data_source_id: normalizeDataSourceId(intakeDataSourceId()) },
          properties: mapped.properties,
        }),
      });
    }
  } catch (error) {
    const shared = unsharedDatabase(error);
    if (shared) warnings.push(shared.message);
    else throw error;
  }
  return { warnings };
}

export async function findLiveContactIdByToken(token: string): Promise<string | null> {
  const schema = await getSchema(contactsDataSourceId());
  const property = findProperty(schema, contactPropertyNames().portalToken);
  if (!property || property.type !== "rich_text") return null;
  const pages = await queryAll(contactsDataSourceId(), { property: property.name, rich_text: { equals: token } }, [property.name]);
  const page = pages.find((item) => isRecord(item) && typeof item.id === "string");
  return isRecord(page) && typeof page.id === "string" ? page.id : null;
}

async function readSharedSchema(id: string): Promise<NotionSchema> {
  try {
    return await getSchema(id);
  } catch (error) {
    const shared = unsharedDatabase(error);
    if (shared) throw shared;
    throw error;
  }
}

async function pagesForContact(dataSourceId: string, relation: NotionProperty, contactId: string, names: string[]): Promise<unknown[]> {
  try {
    return await queryAll(dataSourceId, { property: relation.name, relation: { contains: contactId } }, names);
  } catch (error) {
    const shared = unsharedDatabase(error);
    if (shared) throw shared;
    const pages = await queryAll(dataSourceId, null, names);
    return pages.filter((page) => linkedTo(page, relation.name, contactId));
  }
}

function intakeRelation(schema: NotionSchema): NotionProperty | undefined {
  const configured = process.env.INTAKE_CONTACT_PROP?.trim();
  const named = configured ? findProperty(schema, configured) : undefined;
  if (named?.type === "relation") return named;
  return ["Contact", "Contacts", "Contact(s)"]
    .map((name) => findProperty(schema, name))
    .find((property) => property?.type === "relation");
}

function profileFromPage(page: unknown, schema: NotionSchema): ContactProfile | null {
  if (!isRecord(page) || page.object !== "page" || page.in_trash === true || page.archived === true) return null;
  if (typeof page.id !== "string") return null;
  const props = isRecord(page.properties) ? page.properties : {};
  const names = contactPropertyNames();
  const title = findTitle(schema);
  const rawName = title ? readText(props[title.name]) : "";
  const profile = blankProfile(page.id, formatPersonName(rawName || "Untitled"));
  profile.notionUrl = typeof page.url === "string" ? page.url : null;
  const stage = findProperty(schema, names.funnelStage);
  const funnel = findProperty(schema, names.funnelType);
  const token = findProperty(schema, names.portalToken);
  profile.stage = stage ? readText(props[stage.name]) : "";
  profile.funnelType = funnel ? readText(props[funnel.name]) || null : null;
  profile.portalToken = token ? readText(props[token.name]) || null : null;
  for (const field of PROFILE_FIELDS) {
    const property = findProperty(schema, propertyName(field));
    if (!property) {
      const current = profile.fields.find((item) => item.id === field.id);
      if (current) current.missing = true;
      continue;
    }
    setField(profile, field.id, readField(props[property.name], field.kind));
    const current = profile.fields.find((item) => item.id === field.id);
    if (current) current.options = property.options.map((option) => option.name);
  }
  if (!fieldText(profile, "name") && rawName) setField(profile, "name", rawName);
  return profile;
}

function fieldText(profile: ContactProfile, id: string): string {
  return profile.fields.find((field) => field.id === id)?.value ?? "";
}

function readField(prop: unknown, kind: FieldKind): string {
  if (kind === "checkbox") return readCheckbox(prop) ? "yes" : "no";
  if (kind === "date") return (readDate(prop) ?? "").slice(0, 10);
  if (kind === "multi") return readMulti(prop).join(" | ");
  if (kind === "number") {
    const value = readNumber(prop);
    return value == null ? "" : String(value);
  }
  return readText(prop);
}

function missingWarnings(schema: NotionSchema): string[] {
  return PROFILE_FIELDS.filter((field) => !findProperty(schema, propertyName(field))).map(
    (field) => `Contacts has no "${propertyName(field)}" property, so ${field.label} stays blank.`,
  );
}

function presentNames(schema: NotionSchema): string[] {
  const names = contactPropertyNames();
  const extra = [names.funnelStage, names.funnelType, names.portalToken];
  return [...PROFILE_FIELDS.map((field) => propertyName(field)), ...extra].filter((name, index, all) => findProperty(schema, name) && all.indexOf(name) === index);
}

function touchFromPage(
  page: unknown,
  schema: NotionSchema,
  names: ReturnType<typeof touchpointPropertyNames>,
  title: NotionProperty | undefined,
): Touchpoint | null {
  if (!isRecord(page) || typeof page.id !== "string" || !isRecord(page.properties)) return null;
  const props = page.properties;
  const text = (label: string) => {
    const property = findProperty(schema, label);
    return property ? readText(props[property.name]) || null : null;
  };
  const dateOf = (label: string) => {
    const property = findProperty(schema, label);
    return property ? (readDate(props[property.name]) ?? "").slice(0, 10) || null : null;
  };
  return {
    id: page.id,
    title: title ? readText(props[title.name]) || "Touch" : "Touch",
    date: dateOf(names.date),
    direction: text(names.direction),
    outcome: text(names.outcome),
    nextStep: text(names.nextStep),
    nextFollowUp: dateOf(names.nextFollowUp),
    tidbit: text(names.tidbit),
    gmail: text(names.gmail),
  };
}

function linkedTo(page: unknown, propertyName: string, contactId: string): boolean {
  if (!isRecord(page) || !isRecord(page.properties)) return false;
  return relationIds(page.properties[propertyName]).includes(contactId);
}

function assignIfPresent(schema: NotionSchema, name: string, properties: Record<string, unknown>, warnings: string[], body: Record<string, unknown>): void {
  const property = findProperty(schema, name);
  if (!property) {
    warnings.push(`Touchpoints has no "${name}" property, so that part was left off.`);
    return;
  }
  properties[property.name] = body;
}

function assignOption(schema: NotionSchema, name: string, properties: Record<string, unknown>, warnings: string[], value: string): void {
  const property = findProperty(schema, name);
  if (!property) {
    warnings.push(`Touchpoints has no "${name}" property, so that part was left off.`);
    return;
  }
  if (property.type === "rich_text") {
    properties[property.name] = { rich_text: [{ type: "text", text: { content: value } }] };
    return;
  }
  if (property.type !== "select" && property.type !== "status") {
    warnings.push(`${property.name} is a ${property.type} field, so ${value} was left off the touch.`);
    return;
  }
  const match = property.options.find((option) => option.name.toLowerCase() === value.toLowerCase());
  if (property.options.length > 0 && !match) {
    warnings.push(`${property.name} has no "${value}" option, so it was left off the touch.`);
    return;
  }
  const picked = match?.name ?? value;
  properties[property.name] = property.type === "status" ? { status: { name: picked } } : { select: { name: picked } };
}

function assignText(schema: NotionSchema, name: string, properties: Record<string, unknown>, value: string): void {
  if (!value) return;
  const property = findProperty(schema, name);
  if (!property) return;
  if (property.type === "title") properties[property.name] = { title: [{ type: "text", text: { content: value.slice(0, 1900) } }] };
  else if (property.type === "rich_text") properties[property.name] = { rich_text: [{ type: "text", text: { content: value.slice(0, 1900) } }] };
  else if (property.type === "url") properties[property.name] = { url: value };
}
