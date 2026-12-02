import { findProperty, type NotionProperty, type NotionSchema } from "./notion-map";
import { coerceProperty, type FieldKind } from "./profile";

export type IntakeKind = "buyer" | "seller";

export type IntakeQuestion = {
  id: string;
  label: string;
  aliases: string[];
  kind: "text" | "textarea" | "select" | "multi" | "number";
  options?: string[];
  required?: boolean;
};

export const BUYER_QUESTIONS: IntakeQuestion[] = [
  { id: "areas", label: "Target Areas", aliases: ["Target Area", "Areas"], kind: "text", required: true },
  { id: "price", label: "Price Range", aliases: ["Budget", "Price"], kind: "text", required: true },
  { id: "propertyType", label: "Property Type", aliases: [], kind: "text", required: true },
  { id: "units", label: "Units", aliases: ["Unit Count"], kind: "number", required: true },
  { id: "strategy", label: "Strategy", aliases: ["Investment Strategy"], kind: "select", options: ["Cash flow", "Appreciation", "Both"], required: true },
  { id: "financing", label: "Financing", aliases: ["Financing / Pre-Approval / Proof of Funds"], kind: "textarea", required: true },
  { id: "timeline", label: "Timeline", aliases: [], kind: "text", required: true },
  { id: "experience", label: "Experience", aliases: ["Investing Experience"], kind: "textarea" },
  { id: "priorities", label: "Buyer Priorities (Top 3)", aliases: ["Top 3 Priorities", "Priorities"], kind: "multi", options: ["Cash flow", "Neighborhood", "Condition", "Value-add", "Appreciation", "Tenants in place"], required: true },
  { id: "exchange", label: "1031 Status", aliases: ["1031"], kind: "select", options: ["Not a 1031", "Considering", "In a 1031", "Past exchange"] },
  { id: "plan", label: "Bigger Plan", aliases: ["Bigger Picture"], kind: "textarea" },
  { id: "bestTime", label: "Best Time to Reach", aliases: ["Best Contact Time"], kind: "text" },
];

export const SELLER_QUESTIONS: IntakeQuestion[] = [
  { id: "address", label: "Property Address", aliases: ["Address"], kind: "text", required: true },
  { id: "ownership", label: "Ownership / Mortgage Status", aliases: ["Mortgage Status", "Ownership"], kind: "textarea", required: true },
  { id: "reason", label: "Reason for Selling", aliases: ["Reason"], kind: "textarea", required: true },
  { id: "timeline", label: "Timeline", aliases: ["Selling Timeline"], kind: "text", required: true },
  { id: "price", label: "Price Expectations", aliases: ["Asking Price"], kind: "text", required: true },
  { id: "condition", label: "Condition and Repairs", aliases: ["Condition", "Repairs"], kind: "textarea", required: true },
  { id: "occupancy", label: "Tenants / Occupancy", aliases: ["Occupancy"], kind: "textarea", required: true },
  { id: "exchange", label: "1031 Status", aliases: ["1031 Plans", "1031"], kind: "select", options: ["Not a 1031", "Considering", "In a 1031"] },
  { id: "else", label: "Anything Else", aliases: ["Notes"], kind: "textarea" },
];

export function questionsFor(kind: IntakeKind): IntakeQuestion[] {
  return kind === "seller" ? SELLER_QUESTIONS : BUYER_QUESTIONS;
}

export function validateAnswers(kind: IntakeKind, input: unknown): { answers: Record<string, string>; error?: string } {
  if (!input || typeof input !== "object") return { answers: {}, error: "Send the questionnaire answers." };
  const record = input as Record<string, unknown>;
  const consent = record.consent === true || record.consent === "yes";
  if (!consent) return { answers: {}, error: "Confirm that these answers can be saved on your contact record." };
  const bag = record.answers;
  if (!bag || typeof bag !== "object") return { answers: {}, error: "Send the questionnaire answers." };
  const source = bag as Record<string, unknown>;
  const answers: Record<string, string> = {};
  for (const question of questionsFor(kind)) {
    const raw = source[question.id];
    const value = Array.isArray(raw) ? raw.map((item) => String(item).trim()).filter(Boolean).join(", ") : typeof raw === "string" ? raw.trim() : "";
    if (value.length > 2000) return { answers: {}, error: `${question.label} is too long.` };
    if (question.required && !value) return { answers: {}, error: `${question.label} is required.` };
    if (question.kind === "number" && value && !Number.isFinite(Number(value))) {
      return { answers: {}, error: `${question.label} needs a number.` };
    }
    if (value) answers[question.id] = value;
  }
  return { answers };
}

export function mapIntakeAnswers(
  schema: NotionSchema,
  kind: IntakeKind,
  answers: Record<string, string>,
  contactId: string,
  contactName: string,
  env: Record<string, string | undefined> = process.env,
): { properties: Record<string, unknown>; warnings: string[] } {
  const properties: Record<string, unknown> = {};
  const warnings: string[] = [];
  const used = new Set<string>();
  for (const question of questionsFor(kind)) {
    const value = answers[question.id];
    if (!value) continue;
    const property = findIntakeProperty(schema, [question.label, ...question.aliases]);
    if (!property || used.has(property.name)) continue;
    if (property.type === "relation" || property.type === "title") continue;
    const kindFor = intakeKind(question.kind);
    const result = coerceProperty(property, kindFor, question.kind === "multi" ? value.split(",").map((item) => item.trim()) : value);
    if ("skip" in result) warnings.push(result.skip);
    else {
      properties[result.name] = result.body;
      used.add(property.name);
    }
  }
  const consent = findIntakeProperty(schema, ["Agreement / Consent Signed"]);
  if (consent?.type === "checkbox") properties[consent.name] = { checkbox: true };
  const relationName = env.INTAKE_CONTACT_PROP?.trim() || "";
  const relation =
    (relationName ? findProperty(schema, relationName) : undefined) ??
    findIntakeProperty(schema, ["Contact", "Contacts", "Contact(s)"]);
  if (relation?.type === "relation") {
    properties[relation.name] = { relation: [{ id: contactId }] };
  } else {
    warnings.push("The intake database has no Contact relation, so the row is not linked yet.");
  }
  const title = schema.properties.find((property) => property.type === "title");
  if (title && !properties[title.name]) {
    const label = kind === "seller" ? "Seller intake" : "Buyer intake";
    properties[title.name] = { title: [{ type: "text", text: { content: `${label} · ${contactName}`.slice(0, 1900) } }] };
  }
  delete properties["Lead Status"];
  delete properties["Funnel Stage"];
  delete properties["Funnel Type"];
  return { properties, warnings };
}

export function intakeBlocks(kind: IntakeKind, answers: Record<string, string>, when: string): unknown[] {
  const heading = `${kind === "seller" ? "Seller" : "Buyer"} intake · ${when}`;
  const children: unknown[] = [block("heading_3", heading)];
  for (const question of questionsFor(kind)) {
    const value = answers[question.id];
    if (!value) continue;
    children.push(block("paragraph", `${question.label}: ${value}`));
  }
  return children;
}

function findIntakeProperty(schema: NotionSchema, names: string[]): NotionProperty | undefined {
  const wanted = names.map((name) => name.trim().toLowerCase());
  return schema.properties.find((property) => wanted.includes(property.name.trim().toLowerCase()));
}

function intakeKind(kind: IntakeQuestion["kind"]): FieldKind {
  if (kind === "number") return "number";
  if (kind === "select") return "select";
  if (kind === "multi") return "multi";
  return "text";
}

function block(type: "heading_3" | "paragraph", content: string): unknown {
  const rich = [{ type: "text", text: { content: content.slice(0, 1900) } }];
  return { object: "block", type, [type]: { rich_text: rich } };
}
