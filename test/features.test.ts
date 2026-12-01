import assert from "node:assert/strict";
import { test } from "node:test";
import { attentionThreshold, needsAttention, quietDays } from "../lib/attention";
import { calendarDay } from "../lib/calendar";
import { nextChecklistItem, overdueItems, parseChecklist, serializeChecklist } from "../lib/checklist";
import { demoDeals } from "../lib/demo-data";
import { referralFee } from "../lib/fees";
import { buildGoals, targetsFromEnv } from "../lib/goals";
import { publicDeal } from "../lib/portal-view";
import { buildWeeklySummary } from "../lib/summary";
import { buildView } from "../lib/view";
import type { PipelineBundle, RawDeal } from "../lib/types";

const NOW = Date.parse("2026-12-15T17:00:00.000Z");

test("needs attention skips closed deals and recent contacts", () => {
  assert.equal(attentionThreshold({}), 14);
  assert.equal(attentionThreshold({ ATTENTION_DAYS: "21" }), 21);
  const edited = new Date(NOW - 20 * 86_400_000).toISOString();
  const recent = new Date(NOW - 2 * 86_400_000).toISOString();
  assert.equal(needsAttention("2. Contacted", edited, null, NOW, 14), true);
  assert.equal(needsAttention("2. Contacted", edited, recent, NOW, 14), false);
  assert.equal(quietDays(edited, recent, NOW), 2);
  assert.equal(needsAttention("13. Closed", edited, null, NOW, 14), false);
  assert.equal(needsAttention("Lost", edited, null, NOW, 14), false);
});

test("the buyer board lists the most neglected open deals", () => {
  const view = buildView(bundle("buyer", NOW), NOW);
  const names = view.cards.filter((card) => card.needsAttention).sort((a, b) => b.quietDays - a.quietDays).map((card) => card.name);
  assert.deepEqual(names, ["Lily Chen", "Tom Brooks", "Grace Lindqvist"]);
  assert.equal(view.cards.find((card) => card.name === "Erik Larsen")?.needsAttention, false);
  assert.ok((view.cards.find((card) => card.name === "Nora Haddad")?.checklistOverdue ?? 0) >= 1);
  assert.equal(view.cards.find((card) => card.name === "Nora Haddad")?.nextChecklist?.label, "Inspection");
  assert.equal(view.cards.find((card) => card.name === "Nora Haddad")?.nextChecklist?.overdue, true);
});

test("checklist dates round-trip and ignore junk", () => {
  const items = nextChecklistItem(
    [
      { id: "inspection", due: "2026-12-20", done: false },
      { id: "appraisal", due: "2026-12-10", done: false },
      { id: "financing", due: null, done: false },
      { id: "title", due: null, done: true },
      { id: "walkthrough", due: null, done: false },
      { id: "closing", due: null, done: false },
    ],
  );
  assert.equal(items?.id, "appraisal");
  assert.equal(overdueItems([{ id: "inspection", due: "2026-12-01", done: false }], NOW).length, 1);
  assert.equal(parseChecklist("not json"), null);
  const raw = serializeChecklist([{ id: "title", due: "2026-12-18", done: true }]);
  assert.equal(parseChecklist(raw)?.find((item) => item.id === "title")?.done, true);
});

test("referral fees follow the unit tiers", () => {
  assert.equal(referralFee(1), 200);
  assert.equal(referralFee(2), 500);
  assert.equal(referralFee(4), 1000);
  assert.equal(referralFee(5), 1500);
  assert.equal(referralFee(6), 1800);
  assert.equal(referralFee(0), 0);
});

test("goals compare actuals with the pace line", () => {
  const deals: RawDeal[] = [
    deal({ id: "c1", stage: "13. Closed", gci: 8000, bookedOn: calendarDay(NOW), editedAt: new Date(NOW).toISOString() }),
    deal({ id: "old", stage: "16. Closed", gci: 4000, bookedOn: "2026-01-10", editedAt: "2026-01-10T00:00:00.000Z" }),
    deal({ id: "lost", stage: "Lost", gci: 9000, bookedOn: calendarDay(NOW), editedAt: new Date(NOW).toISOString() }),
    deal({ id: "fee", stage: "Fee Paid", value: 750, units: 3, bookedOn: calendarDay(NOW), editedAt: new Date(NOW).toISOString() }),
  ];
  const targets = targetsFromEnv({
    GOAL_CLOSINGS_MONTH: "2",
    GOAL_CLOSINGS_YEAR: "10",
    GOAL_GCI_MONTH: "16000",
    GOAL_GCI_YEAR: "20000",
    GOAL_PM_FEES_MONTH: "1000",
    GOAL_PM_FEES_YEAR: "5000",
  });
  const goals = buildGoals(deals, NOW, targets);
  assert.equal(goals.month.closings.actual, 1);
  assert.equal(goals.year.closings.actual, 2);
  assert.equal(goals.month.gci.actual, 8000);
  assert.equal(goals.year.gci.actual, 12000);
  assert.equal(goals.month.pmFees.actual, 750);
  assert.equal(goals.month.pmFees.status, "on-track");
  assert.equal(goals.year.gci.status, "behind");
});

test("the client page hides internal notes and other people", () => {
  const page = publicDeal(
    deal({
      id: "nora",
      name: "Nora Haddad",
      stage: "10. Inspection / Due Diligence",
      property: "Linden duplex",
      nextStep: "Call the other buyer Maria Alvarez",
      gci: 9999,
      value: 235000,
      checklist: [{ id: "inspection", due: "2026-12-20", done: false }],
    }),
    "buyer",
    {},
  );
  const encoded = JSON.stringify(page);
  assert.equal(page.stage, "10. Inspection / Due Diligence");
  assert.equal(page.steps[0]?.label, "Inspection");
  assert.equal(page.questionnairePlaceholder, true);
  assert.equal(encoded.includes("Maria Alvarez"), false);
  assert.equal(encoded.includes("9999"), false);
  assert.equal(encoded.includes("235000"), false);
  assert.equal(encoded.includes("Call the other buyer"), false);
});

test("the weekly summary lists stalled deals, due follow-ups, and PM opportunities", () => {
  const summary = buildWeeklySummary(
    [
      { pipeline: "buyer", deals: demoDeals("buyer", NOW) },
      { pipeline: "seller", deals: demoDeals("seller", NOW) },
      { pipeline: "pm", deals: demoDeals("pm", NOW) },
    ],
    NOW,
    14,
  );
  assert.ok(summary.stalled.some((deal) => deal.name === "Lily Chen"));
  assert.equal(summary.stalled.some((deal) => deal.name === "Erik Larsen"), false);
  assert.ok(summary.followUps.some((item) => item.name === "Nora Haddad" && item.overdue));
  assert.ok(summary.pmOpportunities.some((deal) => deal.name === "Dana Reyes"));
  assert.equal(summary.pmOpportunities.some((deal) => deal.name === "Helen Park"), false);
  assert.equal(summary.pmOpportunities.some((deal) => deal.name === "Uma Shah"), false);
});

function bundle(pipeline: "buyer" | "seller" | "pm", now: number): PipelineBundle {
  return {
    pipeline,
    mode: "demo",
    stageNames: [],
    deals: demoDeals(pipeline, now),
    stageProperty: "Buyer Stage",
    valueKind: pipeline === "pm" ? "fee" : "price",
    warnings: [],
    fetchedAt: new Date(now).toISOString(),
    attentionDays: 14,
  };
}

function deal(partial: Partial<RawDeal> & Pick<RawDeal, "id" | "stage">): RawDeal {
  return {
    id: partial.id,
    name: partial.name ?? partial.id,
    stage: partial.stage,
    value: partial.value ?? null,
    gci: partial.gci ?? null,
    probability: null,
    detail: "",
    clients: partial.name ?? partial.id,
    property: partial.property ?? null,
    closingDate: partial.closingDate ?? null,
    listDate: null,
    nextStep: partial.nextStep ?? null,
    dealType: null,
    notionUrl: null,
    editedAt: partial.editedAt ?? new Date(NOW).toISOString(),
    lastContactAt: partial.lastContactAt ?? null,
    units: partial.units ?? null,
    checklist: partial.checklist ?? null,
    portalToken: null,
    bookedOn: partial.bookedOn ?? null,
  };
}
