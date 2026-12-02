import { attentionThreshold } from "./attention";
import { normalizeChecklist, serializeChecklist } from "./checklist";
import {
  contactsDataSourceId,
  contactStageList,
  exclusionLists,
  firstOpenStage,
  formatPersonName,
  hiddenByContactTypes,
  inferSuggestedType,
  isExcludedContact,
  pipelineSource,
  stagesForFunnel,
  type FunnelTypeName,
} from "./contacts";
import {
  contactPropertyNames,
  getConfig,
  dealPropertyNames,
  pmPropertyNames,
  type ContactPropertyNames,
  type DealPropertyNames,
  type PmPropertyNames,
} from "./config";
import { NotionError, PipelineError } from "./errors";
import {
  anyOfFilter,
  collectRelationIds,
  equalsFilter,
  findProperty,
  findTitle,
  isRecord,
  nextPageCursor,
  normalizeDataSourceId,
  pageParentDataSourceId,
  pageTitle,
  clearSelect,
  parseDeal,
  parseSchema,
  readNumber,
  readText,
  relationIds,
  richTextWrite,
  stageWriteBody,
  type DealFields,
  type NotionFilter,
  type NotionProperty,
  type NotionSchema,
} from "./notion-map";
import { mapPool } from "./pool";
import { rememberChecklist } from "./runtime-state";
import type { ChecklistItem, PipelineBundle, PipelineId, RawDeal } from "./types";

const SCHEMA_TTL = 5 * 60 * 1000;
const TITLE_TTL = 10 * 60 * 1000;

const schemaCache = new Map<string, { at: number; schema: NotionSchema }>();
const titleCache = new Map<string, { at: number; title: string | null }>();

type LiveConfig = Extract<ReturnType<typeof getConfig>, { kind: "live" }>;

function requireLive(): LiveConfig {
  const config = getConfig();
  if (config.kind !== "live") {
    throw new PipelineError("Notion is not configured.", 500);
  }
  return config;
}

export async function notionFetch(path: string, init?: RequestInit): Promise<unknown> {
  const config = requireLive();
  let response: Response;
  try {
    response = await fetch(`https://api.notion.com/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Notion-Version": config.notionVersion,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new PipelineError(
      timedOut ? "Notion took too long to answer. Reload the board in a moment." : "The app could not reach Notion.",
      502,
    );
  }
  if (!response.ok) {
    throw new NotionError(response.status, await response.text());
  }
  return response.json() as Promise<unknown>;
}

export async function getSchema(dataSourceId: string): Promise<NotionSchema> {
  const id = normalizeDataSourceId(dataSourceId);
  const cached = schemaCache.get(id);
  if (cached && Date.now() - cached.at < SCHEMA_TTL) return cached.schema;
  const payload = await notionFetch(`/data_sources/${encodeURIComponent(id)}`);
  const schema = parseSchema(payload);
  schemaCache.set(id, { at: Date.now(), schema });
  return schema;
}

export async function queryAll(
  dataSourceId: string,
  filter: NotionFilter | null,
  propertyNames: string[],
): Promise<unknown[]> {
  try {
    return await queryPages(dataSourceId, filter, propertyNames);
  } catch (error) {
    if (error instanceof NotionError && error.status === 400 && propertyNames.length > 0) {
      return queryPages(dataSourceId, filter, []);
    }
    throw error;
  }
}

async function queryPages(
  dataSourceId: string,
  filter: NotionFilter | null,
  propertyNames: string[],
): Promise<unknown[]> {
  const pages: unknown[] = [];
  let cursor: string | undefined;
  const params = new URLSearchParams();
  for (const name of propertyNames) params.append("filter_properties", name);
  const query = params.toString();
  const id = normalizeDataSourceId(dataSourceId);

  do {
    const body: Record<string, unknown> = { page_size: 100 };
    if (filter) body.filter = filter;
    if (cursor) body.start_cursor = cursor;
    const payload = await notionFetch(
      `/data_sources/${encodeURIComponent(id)}/query${query ? `?${query}` : ""}`,
      { method: "POST", body: JSON.stringify(body) },
    );
    if (!isRecord(payload) || !Array.isArray(payload.results)) {
      throw new PipelineError("Notion returned a query the app could not read.", 502);
    }
    pages.push(...payload.results);
    cursor = nextPageCursor(payload, cursor);
  } while (cursor && pages.length < 10000);

  return pages;
}

async function titlesFor(ids: string[]): Promise<{ titles: Map<string, string>; failed: boolean; truncated: boolean }> {
  const unique = [...new Set(ids)].slice(0, 80);
  const titles = new Map<string, string>();
  const missing: string[] = [];
  const now = Date.now();
  for (const id of unique) {
    const cached = titleCache.get(id);
    if (cached && now - cached.at < TITLE_TTL) {
      if (cached.title) titles.set(id, cached.title);
      continue;
    }
    missing.push(id);
  }
  let failed = false;
  await mapPool(missing, 4, async (id) => {
    try {
      const page = await notionFetch(`/pages/${encodeURIComponent(id)}`);
      const title = pageTitle(page);
      titleCache.set(id, { at: Date.now(), title });
      if (title) titles.set(id, title);
    } catch {
      failed = true;
      titleCache.set(id, { at: Date.now(), title: null });
    }
  });
  return { titles, failed, truncated: ids.length > unique.length };
}

function optional(schema: NotionSchema, name: string | undefined): NotionProperty | undefined {
  if (!name) return undefined;
  return findProperty(schema, name);
}

function requireField(schema: NotionSchema, name: string, hint: string): NotionProperty {
  const property = findProperty(schema, name);
  if (!property) {
    throw new PipelineError(`${hint} The database has no property named "${name}".`);
  }
  return property;
}

function fieldProps(fields: DealFields): Array<NotionProperty | undefined> {
  return [
    fields.name,
    fields.title,
    fields.stage,
    fields.value,
    fields.gci,
    fields.probability,
    fields.clients,
    fields.property,
    fields.closing,
    fields.listDate,
    fields.next,
    fields.dealType,
    fields.lastContact,
    fields.checklist,
    fields.portalToken,
    fields.units,
    fields.phone,
    fields.tier,
    fields.leadStatus,
    fields.nextFollowUp,
    fields.daysSinceContact,
    fields.contactType,
    fields.buyerOrSeller,
    ...(fields.extras ?? []),
  ];
}

function propertyList(...fields: Array<NotionProperty | undefined>): string[] {
  const names: string[] = [];
  for (const field of fields) {
    if (field && !names.includes(field.name)) names.push(field.name);
  }
  return names;
}

function dealsFromPages(pages: unknown[], fields: DealFields, titles: Map<string, string>): RawDeal[] {
  const lookup = (id: string) => titles.get(id);
  return pages
    .map((page) => parseDeal(page, fields, lookup))
    .filter((deal): deal is RawDeal => deal !== null);
}

export async function loadLivePipeline(pipeline: PipelineId): Promise<PipelineBundle> {
  if (pipeline === "pm") return loadPm();
  if (pipelineSource() === "contacts") return loadContacts(pipeline);
  return loadDeals(pipeline);
}

async function loadContacts(pipeline: "buyer" | "seller"): Promise<PipelineBundle> {
  const dataSourceId = contactsDataSourceId();
  const names = contactPropertyNames();
  const schema = await getSchema(dataSourceId);
  const warnings: string[] = [];
  const funnelType = findProperty(schema, names.funnelType);
  const funnelStage = findProperty(schema, names.funnelStage);
  if (!funnelType) warnings.push(`Contacts has no "${names.funnelType}" property, so every contact stays unsorted until it exists.`);
  if (!funnelStage) warnings.push(`Contacts has no "${names.funnelStage}" property, so stages cannot be saved yet.`);
  const stageProperty = funnelStage ?? { name: names.funnelStage, id: "missing-stage", type: "select", options: [] };
  const typeProperty = funnelType ?? { name: names.funnelType, id: "missing-type", type: "select", options: [] };
  const filter = contactTabFilter(typeProperty, pipeline);
  const fields = contactFields(schema, names, stageProperty, typeProperty);
  let pages: unknown[];
  try {
    pages = await queryAll(dataSourceId, filter, propertyList(...fieldProps(fields)));
  } catch (error) {
    if (!(error instanceof NotionError) || error.status !== 400) throw error;
    pages = await queryAll(dataSourceId, null, propertyList(...fieldProps(fields)));
  }
  const relation = dealRelationProperty(schema, names.dealRelation);
  const resolved = await titlesFor(pages.flatMap((page) => collectRelationIds(page, [fields.property, fields.title])));
  const relationByDeal = new Map<string, string[]>();
  let deals: RawDeal[] = pages.flatMap((page) => {
    const deal = parseDeal(page, fields, (id) => resolved.titles.get(id));
    if (!deal) return [];
    const typeName = deal.dealType?.trim() ?? "";
    const wanted = pipeline === "buyer" ? "buyer" : "seller";
    if (typeName.toLowerCase() !== wanted && !(pipeline === "buyer" && typeName === "")) return [];
    if (relation && isRecord(page) && isRecord(page.properties)) {
      relationByDeal.set(deal.id, relationIds(page.properties[relation.name]));
    }
    const unsorted = typeName === "";
    return [{
      ...deal,
      name: formatPersonName(deal.name),
      clients: formatPersonName(deal.clients ?? deal.name),
      unsorted,
      dealType: unsorted ? null : typeName.toLowerCase() === "seller" ? "Seller" : "Buyer",
      suggestedType: unsorted ? inferSuggestedType(deal.contactTypes, deal.buyerOrSeller) : null,
    }];
  });
  const excluded = exclusionLists();
  const before = deals.length;
  deals = deals.filter(
    (deal) => !isExcludedContact(deal.leadStatus, deal.tier, excluded) && !hiddenByContactTypes(deal.contactTypes, excluded.contactTypes),
  );
  if (before !== deals.length) {
    warnings.push(`${before - deals.length} contacts were hidden by the lead, tier, or contact-type filters.`);
  }
  if (relation) deals = await attachLinkedDeals(deals, relationByDeal);
  const checklistProperty = findProperty(schema, names.checklist);
  const checklistPersisted = checklistProperty?.type === "rich_text";
  if (!checklistPersisted) {
    warnings.push(
      `No rich text "${names.checklist}" property on Contacts, so checklist edits stay in server memory until this host sleeps.`,
    );
  }
  const apiOptions = funnelStage?.options.map((option) => option.name) ?? [];
  const stageNames =
    apiOptions.length > 0
      ? stagesForFunnel(apiOptions, pipeline === "buyer" ? "Buyer" : "Seller")
      : contactStageList(pipeline === "buyer" ? "Buyer" : "Seller");
  if (apiOptions.length === 0) {
    warnings.push("Funnel Stage returned no options, so the columns are the built-in buyer or seller list.");
  }
  const result = bundle(pipeline, "price", stageProperty.name, stageNames, deals, warnings, checklistPersisted);
  return { ...result, source: "contacts", blankStageLabel: "Unassigned" };
}

export async function assignLiveContact(pageId: string, funnelType: FunnelTypeName): Promise<void> {
  const dataSourceId = contactsDataSourceId();
  const names = contactPropertyNames();
  const schema = await getSchema(dataSourceId);
  const typeProperty = requireField(schema, names.funnelType, "Contacts need a Funnel Type select.");
  const stageProperty = requireField(schema, names.funnelStage, "Contacts need a Funnel Stage select.");
  const optionNames = stageProperty.options.map((option) => option.name);
  const stage = firstOpenStage(optionNames.length > 0 ? stagesForFunnel(optionNames, funnelType) : contactStageList(funnelType));
  await notionFetch(`/pages/${encodeURIComponent(pageId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      properties: {
        ...stageWriteBody(typeProperty.name, "select", funnelType),
        ...stageWriteBody(stageProperty.name, "select", stage),
      },
    }),
  });
}

async function moveContactStage(pipeline: "buyer" | "seller", pageId: string, stage: string): Promise<void> {
  const dataSourceId = contactsDataSourceId();
  const names = contactPropertyNames();
  const schema = await getSchema(dataSourceId);
  const stageProperty = requireField(schema, names.funnelStage, "Contacts need a Funnel Stage select.");
  const allowed = new Set(stagesForFunnel(stageProperty.options.map((option) => option.name), pipeline === "buyer" ? "Buyer" : "Seller"));
  if (stage !== "Unassigned" && !allowed.has(stage)) {
    throw new PipelineError(`"${stage}" is not one of the ${stageProperty.name} options for ${pipeline}s.`);
  }
  const page = await notionFetch(`/pages/${encodeURIComponent(pageId)}`);
  const parentId = pageParentDataSourceId(page);
  if (parentId && normalizeDataSourceId(parentId) !== normalizeDataSourceId(dataSourceId)) {
    throw new PipelineError("That contact is not in the Contacts database.", 404);
  }
  await notionFetch(`/pages/${encodeURIComponent(pageId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      properties: stage === "Unassigned" ? clearSelect(stageProperty.name) : stageWriteBody(stageProperty.name, "select", stage),
    }),
  });
}

async function findContactByToken(token: string): Promise<{ pipeline: PipelineId; deal: RawDeal } | null> {
  const dataSourceId = contactsDataSourceId();
  const names = contactPropertyNames();
  const schema = await getSchema(dataSourceId);
  const tokenProperty = findProperty(schema, names.portalToken);
  const stage = findProperty(schema, names.funnelStage);
  const funnelType = findProperty(schema, names.funnelType);
  if (!tokenProperty || tokenProperty.type !== "rich_text" || !stage || !funnelType) return null;
  const fields = contactFields(schema, names, stage, funnelType);
  const pages = await queryAll(dataSourceId, { property: tokenProperty.name, rich_text: { equals: token } }, propertyList(...fieldProps(fields)));
  const deal = dealsFromPages(pages, fields, new Map()).find((item) => item.portalToken === token);
  if (!deal) return null;
  const named = { ...deal, name: formatPersonName(deal.name) };
  return { pipeline: named.dealType?.toLowerCase() === "seller" ? "seller" : "buyer", deal: named };
}

function contactFields(
  schema: NotionSchema,
  names: ContactPropertyNames,
  stage: NotionProperty,
  funnelType: NotionProperty,
): DealFields {
  return {
    title: findTitle(schema),
    stage,
    dealType: funnelType,
    phone: optional(schema, names.phone),
    tier: optional(schema, names.tier),
    leadStatus: optional(schema, names.leadStatus),
    lastContact: optional(schema, names.lastContact),
    daysSinceContact: optional(schema, names.daysSinceContact),
    nextFollowUp: optional(schema, names.nextFollowUp),
    checklist: optional(schema, names.checklist),
    portalToken: optional(schema, names.portalToken),
    contactType: optional(schema, names.contactType),
    buyerOrSeller: optional(schema, names.buyerOrSeller),
  };
}

function contactTabFilter(funnelType: NotionProperty, pipeline: "buyer" | "seller"): NotionFilter | null {
  if (funnelType.id === "missing-type") return null;
  if (funnelType.type !== "select" && funnelType.type !== "status") return null;
  const buyer = equalsFilter(funnelType.name, funnelType.type, "Buyer");
  const seller = equalsFilter(funnelType.name, funnelType.type, "Seller");
  if (pipeline === "seller") return seller;
  const empty: NotionFilter =
    funnelType.type === "select"
      ? { property: funnelType.name, select: { is_empty: true } }
      : { property: funnelType.name, status: { is_empty: true } };
  return { or: [buyer, empty] };
}

function dealRelationProperty(schema: NotionSchema, configured: string): NotionProperty | undefined {
  const named = findProperty(schema, configured) ?? findProperty(schema, "Deal") ?? findProperty(schema, "Deals");
  return named?.type === "relation" ? named : undefined;
}

async function attachLinkedDeals(deals: RawDeal[], relationByDeal: Map<string, string[]>): Promise<RawDeal[]> {
  const ids = deals.flatMap((deal) => relationByDeal.get(deal.id) ?? []);
  const unique = [...new Set(ids)].slice(0, 80);
  const linked = new Map<string, { price: number | null; gci: number | null; property: string | null }>();
  await mapPool(unique, 4, async (id) => {
    try {
      linked.set(id, await readLinkedDeal(id));
    } catch {
      linked.set(id, { price: null, gci: null, property: null });
    }
  });
  return deals.map((deal) => {
    const related = relationByDeal.get(deal.id) ?? [];
    const info = related.map((id) => linked.get(id)).find((item) => item && (item.price != null || item.gci != null || item.property));
    if (!info) return deal;
    return {
      ...deal,
      value: info.price ?? deal.value,
      gci: info.gci ?? deal.gci,
      property: info.property ?? deal.property,
      detail: [deal.detail, info.property].filter(Boolean).join(" · "),
    };
  });
}

async function readLinkedDeal(pageId: string): Promise<{ price: number | null; gci: number | null; property: string | null }> {
  const page = await notionFetch(`/pages/${encodeURIComponent(pageId)}`);
  if (!isRecord(page) || !isRecord(page.properties)) return { price: null, gci: null, property: null };
  const names = dealPropertyNames();
  const props = page.properties;
  const readNamed = (wanted: string) => {
    const entry = Object.entries(props).find(([key, value]) => key === wanted || (isRecord(value) && value.name === wanted));
    return entry?.[1];
  };
  const propertyValue = readNamed(names.property);
  const propertyText = readText(propertyValue);
  return {
    price: readNumber(readNamed(names.price)),
    gci: readNumber(readNamed(names.gci)),
    property: propertyText || null,
  };
}

async function loadDeals(pipeline: "buyer" | "seller"): Promise<PipelineBundle> {
  const config = requireLive();
  if (!config.dealId) {
    throw new PipelineError("Set DEAL_DATASOURCE_ID to load buyer and seller deals.");
  }
  const names = dealPropertyNames();
  const schema = await getSchema(config.dealId);
  const stageName = pipeline === "buyer" ? names.buyerStage : names.sellerStage;
  const stage = requireField(
    schema,
    stageName,
    pipeline === "buyer" ? "Buyer cards need a Buyer Stage property." : "Seller cards need a Seller Stage property.",
  );
  if (stage.type !== "status" && stage.type !== "select") {
    throw new PipelineError(
      `${stage.name} is a ${stage.type} field. The app can move cards when that property is a status or a select.`,
    );
  }
  const dealType = requireField(schema, names.dealType, "Deals need a Deal Type property so buyers and sellers can be split.");
  let filter: NotionFilter;
  try {
    filter = anyOfFilter(
      dealType.name,
      dealType.type,
      pipeline === "buyer" ? names.buyerTypes : names.sellerTypes,
    );
  } catch (error) {
    throw new PipelineError(error instanceof Error ? error.message : "Deal Type cannot be filtered.");
  }

  const fields = dealFields(schema, names, stage, dealType);
  const pages = await queryAll(config.dealId, filter, propertyList(...fieldProps(fields)));
  const relationFields = [fields.clients, fields.property, fields.name, fields.title].filter(
    (field): field is NotionProperty => Boolean(field),
  );
  const relationTargets = pages.flatMap((page) => collectRelationIds(page, relationFields));
  const resolved = await titlesFor(relationTargets);
  const deals = dealsFromPages(pages, fields, resolved.titles);
  const warnings = fieldWarnings(names, schema, resolved.failed, resolved.truncated);
  const checklistProperty = findProperty(schema, names.checklist);
  const checklistPersisted = checklistProperty?.type === "rich_text";
  if (!checklistPersisted) {
    warnings.push(
      checklistProperty
        ? `${checklistProperty.name} is a ${checklistProperty.type} field, so checklist edits stay in server memory. A rich text property can store them in Notion.`
        : `No "${names.checklist}" property, so checklist edits stay in server memory until this host sleeps.`,
    );
  }
  const stageNames = stage.options.map((option) => option.name);

  return bundle(pipeline, "price", stage.name, stageNames, deals, warnings, checklistPersisted);
}

async function loadPm(): Promise<PipelineBundle> {
  const config = requireLive();
  if (!config.pmId) {
    throw new PipelineError("Set PM_DATASOURCE_ID to load property-management referrals.");
  }
  const names = pmPropertyNames();
  const schema = await getSchema(config.pmId);
  const stage = requireField(schema, names.stage, "Referral cards need a Stage property.");
  if (stage.type !== "status" && stage.type !== "select") {
    throw new PipelineError(
      `${stage.name} is a ${stage.type} field. The app can move cards when that property is a status or a select.`,
    );
  }
  const fields = pmFields(schema, names, stage);
  const pages = await queryAll(config.pmId, null, propertyList(...fieldProps(fields)));
  const relationFields = [fields.property, fields.name, fields.title].filter(
    (field): field is NotionProperty => Boolean(field),
  );
  const resolved = await titlesFor(pages.flatMap((page) => collectRelationIds(page, relationFields)));
  const deals = dealsFromPages(pages, fields, resolved.titles);
  const warnings: string[] = [];
  if (!findProperty(schema, names.fee)) {
    warnings.push(`No "${names.fee}" property, so fee totals stay blank. Fee Estimate is read from Notion and is not recalculated.`);
  }
  if (resolved.failed) warnings.push(relationWarning());
  if (resolved.truncated) warnings.push("Some linked records were skipped so the board could finish loading.");
  return bundle("pm", "fee", stage.name, stage.options.map((option) => option.name), deals, warnings, false);
}

export async function moveLiveDeal(pipeline: PipelineId, pageId: string, stage: string): Promise<void> {
  if (pipeline !== "pm" && pipelineSource() === "contacts") {
    await moveContactStage(pipeline, pageId, stage);
    return;
  }
  const config = requireLive();
  const dataSourceId = pipeline === "pm" ? config.pmId : config.dealId;
  if (!dataSourceId) {
    throw new PipelineError(pipeline === "pm" ? "Set PM_DATASOURCE_ID." : "Set DEAL_DATASOURCE_ID.");
  }
  const schema = await getSchema(dataSourceId);
  const stageName =
    pipeline === "pm"
      ? pmPropertyNames().stage
      : pipeline === "buyer"
        ? dealPropertyNames().buyerStage
        : dealPropertyNames().sellerStage;
  const stageProperty = requireField(schema, stageName, "The stage property is missing.");
  const allowed = new Set(stageProperty.options.map((option) => option.name));
  if (allowed.size > 0 && !allowed.has(stage)) {
    throw new PipelineError(`"${stage}" is not one of the ${stageProperty.name} options in Notion.`);
  }
  const page = await notionFetch(`/pages/${encodeURIComponent(pageId)}`);
  const parentId = pageParentDataSourceId(page);
  if (parentId && normalizeDataSourceId(parentId) !== normalizeDataSourceId(dataSourceId)) {
    throw new PipelineError("That card is not in this pipeline.", 404);
  }
  await notionFetch(`/pages/${encodeURIComponent(pageId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      properties: stageWriteBody(stageProperty.name, stageProperty.type, stage),
    }),
  });
}

function dealFields(
  schema: NotionSchema,
  names: DealPropertyNames,
  stage: NotionProperty,
  dealType: NotionProperty,
): DealFields {
  return {
    name: optional(schema, names.name),
    title: findTitle(schema),
    stage,
    value: optional(schema, names.price),
    gci: optional(schema, names.gci),
    probability: optional(schema, names.probability),
    clients: optional(schema, names.clients),
    property: optional(schema, names.property),
    closing: optional(schema, names.closing),
    listDate: optional(schema, names.listDate),
    next: optional(schema, names.next),
    dealType,
    lastContact: optional(schema, names.lastContact),
    checklist: optional(schema, names.checklist),
    portalToken: optional(schema, names.portalToken),
  };
}

function pmFields(schema: NotionSchema, names: PmPropertyNames, stage: NotionProperty): DealFields {
  const units = optional(schema, names.units);
  const source = optional(schema, names.source);
  return {
    name: optional(schema, names.name),
    title: findTitle(schema),
    stage,
    value: optional(schema, names.fee),
    property: optional(schema, names.property),
    next: optional(schema, names.next),
    units,
    portalToken: optional(schema, names.portalToken),
    extras: [units, source].filter((field): field is NotionProperty => Boolean(field)),
  };
}

function fieldWarnings(
  names: DealPropertyNames,
  schema: NotionSchema,
  relationsFailed: boolean,
  truncated: boolean,
): string[] {
  const warnings: string[] = [];
  if (!findProperty(schema, names.price)) {
    warnings.push(`No "${names.price}" property, so price totals stay blank.`);
  }
  if (!findProperty(schema, names.gci)) {
    warnings.push(`No "${names.gci}" property, so GCI totals stay blank.`);
  }
  if (relationsFailed) warnings.push(relationWarning());
  if (truncated) warnings.push("Some linked records were skipped so the board could finish loading.");
  return warnings;
}

function relationWarning(): string {
  return "Some linked contact or property names could not be loaded. Share those databases with the integration to show them on the cards.";
}

function bundle(
  pipeline: PipelineId,
  valueKind: PipelineBundle["valueKind"],
  stageProperty: string,
  stageNames: string[],
  deals: RawDeal[],
  warnings: string[],
  checklistPersisted: boolean,
): PipelineBundle {
  const names = stageNames.length > 0 ? stageNames : uniqueStages(deals);
  if (stageNames.length === 0) {
    warnings = [
      ...warnings,
      "Notion did not list stage options, so the columns are the stages currently on the cards.",
    ];
  }
  return {
    pipeline,
    mode: "live",
    stageNames: names,
    deals,
    stageProperty,
    valueKind,
    warnings,
    fetchedAt: new Date().toISOString(),
    attentionDays: attentionThreshold(),
    checklistPersisted,
  };
}

export async function saveLiveChecklist(
  pageId: string,
  items: ChecklistItem[],
): Promise<{ persisted: boolean; warning?: string }> {
  const names = pipelineSource() === "contacts" ? contactPropertyNames() : dealPropertyNames();
  const dataSourceId = pipelineSource() === "contacts" ? contactsDataSourceId() : requireLive().dealId;
  const property = await writableRichText(dataSourceId, names.checklist);
  const normalized = normalizeChecklist(items);
  if (!property) {
    rememberChecklist(pageId, normalized);
    return {
      persisted: false,
      warning: `Add a rich text property named "${names.checklist}" to keep this checklist in Notion. This copy stays in server memory.`,
    };
  }
  await patchRichText(pageId, property.name, serializeChecklist(normalized));
  return { persisted: true };
}

export async function saveLivePortalToken(
  pipeline: PipelineId,
  pageId: string,
  token: string,
): Promise<{ persisted: boolean; warning?: string }> {
  const config = requireLive();
  const dataSourceId =
    pipeline === "pm" ? config.pmId : pipelineSource() === "contacts" ? contactsDataSourceId() : config.dealId;
  const propertyName =
    pipeline === "pm"
      ? pmPropertyNames().portalToken
      : pipelineSource() === "contacts"
        ? contactPropertyNames().portalToken
        : dealPropertyNames().portalToken;
  const property = await writableRichText(dataSourceId, propertyName);
  if (!property) {
    return {
      persisted: false,
      warning: `Add a rich text property named "${propertyName}" to keep client links after this host sleeps.`,
    };
  }
  await patchRichText(pageId, property.name, token);
  return { persisted: true };
}

export async function findLiveDealByToken(token: string): Promise<{ pipeline: PipelineId; deal: RawDeal } | null> {
  if (pipelineSource() === "contacts") {
    const contact = await findContactByToken(token);
    if (contact) return contact;
  }
  const config = requireLive();
  const searches: Array<{ pipeline: PipelineId; dataSourceId: string }> = [];
  if (config.dealId) {
    searches.push({ pipeline: "buyer", dataSourceId: config.dealId }, { pipeline: "seller", dataSourceId: config.dealId });
  }
  if (config.pmId) searches.push({ pipeline: "pm", dataSourceId: config.pmId });
  for (const search of searches) {
    const schema = await getSchema(search.dataSourceId);
    const propertyName = search.pipeline === "pm" ? pmPropertyNames().portalToken : dealPropertyNames().portalToken;
    const property = findProperty(schema, propertyName);
    if (!property || property.type !== "rich_text") continue;
    const filter: NotionFilter = { property: property.name, rich_text: { equals: token } };
    const fields = fieldsFor(schema, search.pipeline);
    if (!fields) continue;
    const pages = await queryAll(search.dataSourceId, filter, propertyList(...fieldProps(fields)));
    const deal = dealsFromPages(pages, fields, new Map()).find((item) => item.portalToken === token);
    if (deal) return { pipeline: search.pipeline, deal };
  }
  return null;
}

function fieldsFor(schema: NotionSchema, pipeline: PipelineId): DealFields | null {
  if (pipeline === "pm") {
    const names = pmPropertyNames();
    const stage = findProperty(schema, names.stage);
    return stage ? pmFields(schema, names, stage) : null;
  }
  const names = dealPropertyNames();
  const stage = findProperty(schema, pipeline === "buyer" ? names.buyerStage : names.sellerStage);
  const dealType = findProperty(schema, names.dealType);
  return stage && dealType ? dealFields(schema, names, stage, dealType) : null;
}

async function writableRichText(dataSourceId: string | undefined, propertyName: string): Promise<NotionProperty | null> {
  if (!dataSourceId) return null;
  const schema = await getSchema(dataSourceId);
  const property = findProperty(schema, propertyName);
  if (!property || property.type !== "rich_text") return null;
  return property;
}

async function patchRichText(pageId: string, propertyName: string, content: string): Promise<void> {
  await notionFetch(`/pages/${encodeURIComponent(pageId)}`, {
    method: "PATCH",
    body: JSON.stringify({ properties: richTextWrite(propertyName, content) }),
  });
}

function uniqueStages(deals: RawDeal[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const deal of deals) {
    const stage = deal.stage.trim();
    if (!stage || seen.has(stage)) continue;
    seen.add(stage);
    names.push(stage);
  }
  return names;
}
