import assert from "node:assert/strict";
import { after, test } from "node:test";
import { contactStageList, firstOpenStage, formatPersonName, isExcludedContact, stagesForFunnel } from "../lib/contacts";
import { contactsForTab, sampleContacts } from "../lib/demo-data";
import { assignDemoContact, getDemoContacts, resetDemoStore } from "../lib/demo-store";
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
  assert.equal(isExcludedContact("Vendor", "Partner", { leadStatuses: [], tiers: [] }), false);
  assert.equal(isExcludedContact("Vendor", "A", { leadStatuses: ["Vendor"], tiers: [] }), true);
  assert.equal(isExcludedContact("Active", "Referral Partner", { leadStatuses: [], tiers: ["Referral Partner"] }), true);
  assert.equal(isExcludedContact("Active", "A", { leadStatuses: ["Vendor"], tiers: ["Referral Partner"] }), false);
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
  assert.deepEqual(buyers.unsorted.map((card) => card.name).sort(), ["Elena Ruiz", "Jordan Novak"]);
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
