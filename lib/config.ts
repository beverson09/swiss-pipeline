import { contactsDataSourceId, pipelineSource } from "./contacts";

export type AppConfig =
  | { kind: "misconfigured"; message: string }
  | { kind: "demo"; password: string; usingDefaultPassword: boolean }
  | {
      kind: "live";
      password: string;
      token: string;
      dealId?: string;
      pmId?: string;
      contactsId: string;
      source: "contacts" | "deals";
      notionVersion: string;
    };

const DEMO_PASSWORD = "swiss-demo";

export function getConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const token = clean(env.NOTION_TOKEN);
  const password = clean(env.APP_PASSWORD);
  const dealId = clean(env.DEAL_DATASOURCE_ID);
  const pmId = clean(env.PM_DATASOURCE_ID);

  if (!token) {
    return {
      kind: "demo",
      password: password || DEMO_PASSWORD,
      usingDefaultPassword: !password,
    };
  }
  if (!password) {
    return {
      kind: "misconfigured",
      message:
        "APP_PASSWORD is required when NOTION_TOKEN is set, so the client board is not left open on the internet.",
    };
  }
  const source = pipelineSource(env);
  if (source === "deals" && !dealId && !pmId) {
    return {
      kind: "misconfigured",
      message: "Set DEAL_DATASOURCE_ID and PM_DATASOURCE_ID. The Notion token is set, and there is no database to read.",
    };
  }
  return {
    kind: "live",
    password,
    token,
    dealId: dealId || undefined,
    pmId: pmId || undefined,
    contactsId: contactsDataSourceId(env),
    source,
    notionVersion: clean(env.NOTION_VERSION) || "2026-03-11",
  };
}

export type DealPropertyNames = {
  name: string;
  buyerStage: string;
  sellerStage: string;
  dealType: string;
  price: string;
  probability: string;
  clients: string;
  property: string;
  closing: string;
  listDate: string;
  gci: string;
  next: string;
  lastContact: string;
  checklist: string;
  portalToken: string;
  buyerTypes: string[];
  sellerTypes: string[];
};

export type ContactPropertyNames = {
  funnelType: string;
  funnelStage: string;
  phone: string;
  tier: string;
  leadStatus: string;
  lastContact: string;
  daysSinceContact: string;
  nextFollowUp: string;
  checklist: string;
  portalToken: string;
  dealRelation: string;
  contactType: string;
  buyerOrSeller: string;
};

export type PmPropertyNames = {
  name: string;
  stage: string;
  fee: string;
  property: string;
  next: string;
    units: string;
    source: string;
    portalToken: string;
  };

export function dealPropertyNames(env: Record<string, string | undefined> = process.env): DealPropertyNames {
  return {
    name: setting(env, "DEAL_NAME_PROP", "Deal Name"),
    buyerStage: setting(env, "BUYER_STAGE_PROP", "Buyer Stage"),
    sellerStage: setting(env, "SELLER_STAGE_PROP", "Seller Stage"),
    dealType: setting(env, "DEAL_TYPE_PROP", "Deal Type"),
    price: setting(env, "PRICE_PROP", "Price"),
    probability: setting(env, "PROBABILITY_PROP", "Probability %"),
    clients: setting(env, "CLIENTS_PROP", "Client(s)"),
    property: setting(env, "PROPERTY_PROP", "Property"),
    closing: setting(env, "CLOSING_DATE_PROP", "Closing Date (Scheduled)"),
    listDate: setting(env, "LIST_DATE_PROP", "List Date"),
    gci: setting(env, "GCI_PROP", "Est. GCI"),
    next: setting(env, "NEXT_STEP_PROP", "Next Step"),
    lastContact: setting(env, "LAST_CONTACT_PROP", "Last Contact"),
    checklist: setting(env, "CHECKLIST_PROP", "Closing Checklist"),
    portalToken: setting(env, "PORTAL_TOKEN_PROP", "Portal Token"),
    buyerTypes: listSetting(env, "BUYER_DEAL_TYPES", ["Buyer", "Dual / Both Sides"]),
    sellerTypes: listSetting(env, "SELLER_DEAL_TYPES", ["Seller (Listing)", "Dual / Both Sides"]),
  };
}

export function contactPropertyNames(env: Record<string, string | undefined> = process.env): ContactPropertyNames {
  return {
    funnelType: setting(env, "FUNNEL_TYPE_PROP", "Funnel Type"),
    funnelStage: setting(env, "FUNNEL_STAGE_PROP", "Funnel Stage"),
    phone: setting(env, "PHONE_PROP", "Mobile Phone"),
    tier: setting(env, "TIER_PROP", "Relationship Tier"),
    leadStatus: setting(env, "LEAD_STATUS_PROP", "Lead Status"),
    lastContact: setting(env, "LAST_CONTACT_PROP", "Last Contact Date"),
    daysSinceContact: setting(env, "DAYS_SINCE_CONTACT_PROP", "Days Since Contact"),
    nextFollowUp: setting(env, "NEXT_FOLLOW_UP_PROP", "Next Follow-Up Date"),
    checklist: setting(env, "CHECKLIST_PROP", "Closing Checklist"),
    portalToken: setting(env, "PORTAL_TOKEN_PROP", "Portal Token"),
    dealRelation: setting(env, "DEAL_RELATION_PROP", "Deals"),
    contactType: setting(env, "CONTACT_TYPE_PROP", "Contact Type"),
    buyerOrSeller: setting(env, "BUYER_OR_SELLER_PROP", "Buyer or Seller"),
  };
}

export function pmPropertyNames(env: Record<string, string | undefined> = process.env): PmPropertyNames {
  return {
    name: setting(env, "PM_NAME_PROP", "Name"),
    stage: setting(env, "PM_STAGE_PROP", "Stage"),
    fee: setting(env, "PM_FEE_PROP", "Fee Estimate"),
    property: setting(env, "PM_PROPERTY_PROP", "Property"),
    next: setting(env, "PM_NEXT_STEP_PROP", "Next Step"),
    units: setting(env, "PM_UNITS_PROP", "Units"),
    source: setting(env, "PM_SOURCE_PROP", "Source"),
    portalToken: setting(env, "PORTAL_TOKEN_PROP", "Portal Token"),
  };
}

function setting(env: Record<string, string | undefined>, key: string, fallback: string): string {
  return clean(env[key]) || fallback;
}

function listSetting(env: Record<string, string | undefined>, key: string, fallback: string[]): string[] {
  const value = clean(env[key]);
  if (!value) return fallback;
  const parts = value.split("|").map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 ? parts : fallback;
}

function clean(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}
