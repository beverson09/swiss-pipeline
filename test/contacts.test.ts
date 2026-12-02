import assert from "node:assert/strict";
import { after, test } from "node:test";
import { contactStageList, exclusionLists, firstOpenStage, formatPersonName, hiddenByContactTypes, inferSuggestedType, isExcludedContact, stagesForFunnel } from "../lib/contacts";
import { contactPropertyNames } from "../lib/config";
import { contactsForTab, sampleContacts } from "../lib/demo-data";
import { assignDemoContact, getDemoContacts, resetDemoStore } from "../lib/demo-store";
import { nextPageCursor, parseDeal } from "../lib/notion-map";
import { buildView } from "../lib/view";

after(() => resetDemoStore());

test("contact names flip from Last, First to First Last", () => {
  assert.equal(formatPersonName("Alvarez, Maria"), "Maria Alvarez");
  assert.equal(formatPersonName("Cher"), "Cher");
  assert.equal(formatPersonName("  "), "Untitled");
});

test("seller stages omit the shared 2. Contacted option and keep API order", () => {
  const options = [
    "1. New Seller Lead",
    "2. Contacted",
    "2b. Listing Consult Scheduled",
    "12. Under Contract (Seller)",
    "Future seller step",
    "Lost / Paused",
  ];
  assert.deepEqual(stagesForFunnel(options, "Seller"), [
    "1. New Seller Lead",
    "2b. Listing Consult Scheduled",
    "12. Under Contract (Seller)",
    "Future seller step",
  ]);
  assert.equal(stagesForFunnel(options, "Buyer").includes("2. Contacted"), true);
  assert.equal(stagesForFunnel(options, "Buyer").includes("2b. Listing Consult Scheduled"), false);
  assert.equal(firstOpenStage(contactStageList("Seller")), "1. New Seller Lead");
});

test("vendor and partner contacts are skipped only when the filter names them", () => {
  const empty = { leadStatuses: [], tiers: [], contactTypes: [] };
  assert.equal(isExcludedContact("Vendor", "Partner", empty), false);
  assert.equal(isExcludedContact("Vendor", "A", { leadStatuses: ["Vendor"], tiers: [], contactTypes: [] }), true);
  assert.equal(isExcludedContact("Active", "Referral Partner", { leadStatuses: [], tiers: ["Referral Partner"], contactTypes: [] }), true);
  assert.equal(isExcludedContact("Active", "A", { leadStatuses: ["Vendor"], tiers: ["Referral Partner"], contactTypes: [] }), false);
});

test("sample contacts split into buyer, seller, unassigned, and unsorted", () => {
  const now = Date.parse("2026-12-15T17:00:00.000Z");
  const contacts = sampleContacts(now);
  const buyers = buildView(
    {
      pipeline: "buyer",
      mode: "demo",
      stageNames: contactStageList("Buyer"),
      deals: contactsForTab(contacts, "buyer"),
      stageProperty: "Funnel Stage",
      valueKind: "price",
      warnings: [],
      fetchedAt: new Date(now).toISOString(),
      blankStageLabel: "Unassigned",
      attentionDays: 14,
      source: "contacts",
    },
    now,
  );
  assert.equal(buyers.cards.some((card) => card.name === "Maria Alvarez"), true);
  assert.equal(buyers.cards.find((card) => card.name === "Priya Patel")?.stage, "");
  assert.equal(buyers.phases[0]?.name, "Unassigned");
  assert.deepEqual(buyers.unsorted.map((card) => card.name).sort(), ["Elena Ruiz", "Imani Okoye", "Jordan Novak", "Lena Shah"]);
  assert.equal(buyers.unsorted.find((card) => card.name === "Imani Okoye")?.suggestedType, "Buyer");
  assert.equal(buyers.unsorted.find((card) => card.name === "Lena Shah")?.suggestedType, "Buyer");
  assert.equal(buyers.unsorted.find((card) => card.name === "Jordan Novak")?.suggestedType, null);
  assert.equal(buyers.unsorted.some((card) => card.name === "Pat Ng"), false);
  assert.equal(buyers.cards.some((card) => card.name === "Pat Ng"), false);
  assert.equal(buyers.cards.some((card) => card.name === "Jordan Novak"), false);
  assert.equal(buyers.cards.find((card) => card.name === "Maria Alvarez")?.phone, "614-555-0101");
  assert.ok(buyers.cards.find((card) => card.name === "Nora Haddad")?.gci);

  const sellers = contactsForTab(contacts, "seller").map((contact) => contact.name);
  assert.equal(sellers.includes("Hannah Price"), true);
  assert.equal(sellers.includes("Jordan Novak"), false);
  assert.equal(sellers.includes("Maria Alvarez"), false);
});

test("choosing a funnel type for an unsorted contact starts them at the first stage", () => {
  resetDemoStore();
  assignDemoContact("c7", "Seller");
  const sellers = getDemoContacts("seller");
  const jordan = sellers.find((contact) => contact.id === "c7");
  assert.equal(jordan?.stage, "1. New Seller Lead");
  assert.equal(jordan?.unsorted, false);
  assert.equal(getDemoContacts("buyer").some((contact) => contact.id === "c7"), false);
});

test("contact property defaults match the live Contacts database and stay overridable", () => {
  const names = contactPropertyNames({});
  assert.equal(names.phone, "Mobile Phone");
  assert.equal(names.nextFollowUp, "Next Follow-Up Date");
  assert.equal(names.lastContact, "Last Contact Date");
  assert.equal(names.dealRelation, "Deals");
  assert.equal(names.contactType, "Contact Type");
  assert.equal(names.buyerOrSeller, "Buyer or Seller");
  const overridden = contactPropertyNames({ PHONE_PROP: "Cell", DEAL_RELATION_PROP: "Deal" });
  assert.equal(overridden.phone, "Cell");
  assert.equal(overridden.dealRelation, "Deal");
  assert.deepEqual(exclusionLists({}).contactTypes, ["CPA", "Lender", "Contractor"]);
  assert.deepEqual(exclusionLists({ EXCLUDE_CONTACT_TYPES: "Vendor|Attorney" }).contactTypes, ["Vendor", "Attorney"]);
});

test("a contact is hidden only when every Contact Type is non-client", () => {
  assert.equal(hiddenByContactTypes([]), false);
  assert.equal(hiddenByContactTypes(undefined), false);
  assert.equal(hiddenByContactTypes(["CPA"]), true);
  assert.equal(hiddenByContactTypes(["lender"]), true);
  assert.equal(hiddenByContactTypes(["Contractor", "CPA"]), true);
  assert.equal(hiddenByContactTypes(["CPA", "Investor Buyer"]), false);
  assert.equal(hiddenByContactTypes(["Buyer"]), false);
  assert.equal(hiddenByContactTypes(["Past Client"]), false);
  assert.equal(hiddenByContactTypes(["Vendor"]), true);
  assert.equal(hiddenByContactTypes(["CPA"], []), true);
});

test("Buyer or Seller and Investor Buyer suggest a side without being a Funnel Type", () => {
  assert.equal(inferSuggestedType(["Investor Buyer"], []), "Buyer");
  assert.equal(inferSuggestedType([], ["Buyer"]), "Buyer");
  assert.equal(inferSuggestedType(["CPA"], ["Seller"]), "Seller");
  assert.equal(inferSuggestedType(["Investor Buyer"], ["Seller"]), "Buyer");
  assert.equal(inferSuggestedType([], []), null);
});

test("a contact page with missing properties still parses", () => {
  const stage = { name: "Funnel Stage", id: "stage", type: "select", options: [] };
  const deal = parseDeal(
    { object: "page", id: "page-1", properties: { Name: { type: "title", title: [{ plain_text: "Ng, Pat" }] } } },
    {
      stage,
      title: { name: "Name", id: "title", type: "title", options: [] },
      phone: { name: "Mobile Phone", id: "phone", type: "phone_number", options: [] },
      contactType: { name: "Contact Type", id: "types", type: "multi_select", options: [] },
      buyerOrSeller: { name: "Buyer or Seller", id: "side", type: "multi_select", options: [] },
      lastContact: { name: "Last Contact Date", id: "last", type: "date", options: [] },
    },
    () => undefined,
  );
  assert.equal(deal?.name, "Ng, Pat");
  assert.equal(deal?.phone, null);
  assert.equal(deal?.stage, "");
  assert.deepEqual(deal?.contactTypes, []);
  assert.deepEqual(deal?.buyerOrSeller, []);
  assert.equal(deal?.lastContactAt, null);
});

test("contact queries keep asking for the next page and stop on a repeated cursor", () => {
  assert.equal(nextPageCursor({ has_more: true, next_cursor: "page-2" }), "page-2");
  assert.equal(nextPageCursor({ has_more: false, next_cursor: "page-2" }), undefined);
  assert.equal(nextPageCursor({ has_more: true, next_cursor: "page-2" }, "page-2"), undefined);
  assert.equal(nextPageCursor({ has_more: true }), undefined);
});
