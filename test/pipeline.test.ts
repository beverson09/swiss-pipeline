import assert from "node:assert/strict";
import { after, test } from "node:test";
import { agingFor, daysSince } from "../lib/aging";
import { passwordsMatch, rejectsCrossSite, signSession, verifySession } from "../lib/auth";
import { getConfig } from "../lib/config";
import { demoDeals, demoStageNames } from "../lib/demo-data";
import { getDemoDeals, moveDemoDeal, resetDemoStore } from "../lib/demo-store";
import { formatMoney } from "../lib/money";
import {
  anyOfFilter,
  asPercent,
  normalizeDataSourceId,
  parseDeal,
  parseSchema,
  readNumber,
  stageWriteBody,
} from "../lib/notion-map";
import { assignStages, normalizeStage } from "../lib/phases";
import { allowAttempt } from "../lib/rate-limit";
import { buildView } from "../lib/view";
import type { PipelineBundle, PipelineId } from "../lib/types";

after(() => {
  resetDemoStore();
});

test("sample boards group into the funnel and flag stalled deals", () => {
  const now = Date.now();
  const buyer = viewFor("buyer", now);
  assert.deepEqual(
    buyer.phases.filter((phase) => phase.kind === "flow").map((phase) => phase.count),
    [5, 3, 2, 2, 1, 1, 1],
  );
  assert.equal(buyer.stats.openCount, 14);
  assert.equal(buyer.stats.stalled, 2);
  assert.equal(buyer.stats.leadToClosePct, 7);
  assert.equal(buyer.phases[0]?.conversionToNext, 67);
  assert.equal(buyer.cards.find((card) => card.name === "Tom Brooks")?.aging, "red");
  assert.equal(buyer.cards.find((card) => card.name === "Kwame Osei")?.aging, "amber");
  assert.equal(buyer.cards.find((card) => card.name === "Maria Alvarez")?.aging, "fresh");
  assert.equal(buyer.cards.find((card) => card.name === "Erik Larsen")?.aging, "terminal");
  assert.equal(buyer.cards.find((card) => card.name === "André Moreau")?.dual, true);

  const seller = viewFor("seller", now);
  assert.deepEqual(
    seller.phases.filter((phase) => phase.kind === "flow").map((phase) => phase.count),
    [3, 2, 1, 1, 1, 1],
  );
  assert.equal(seller.stats.stalled, 1);

  const referrals = viewFor("pm", now);
  assert.equal(referrals.valueKind, "fee");
  assert.equal(referrals.stats.openCount, 8);
  assert.equal(referrals.stats.openValue, 6500);
  assert.equal(referrals.stats.leadToClosePct, 22);
  assert.equal(referrals.phases.find((phase) => phase.kind === "lost")?.count, 2);
});

test("every sample stage lands in a known phase", () => {
  for (const pipeline of ["buyer", "seller", "pm"] as PipelineId[]) {
    const assignment = assignStages(pipeline, demoStageNames(pipeline));
    assert.equal(assignment.phases.some((phase) => phase.kind === "other"), false);
    const placed = new Set(assignment.phases.flatMap((phase) => phase.stages.map(normalizeStage)));
    for (const stage of demoStageNames(pipeline)) {
      assert.equal(placed.has(normalizeStage(stage)), true, stage);
    }
    for (const deal of demoDeals(pipeline)) {
      assert.equal(placed.has(normalizeStage(deal.stage)), true, deal.stage);
    }
  }
});

test("new stages sit beside their neighbors and lost names stay out of the funnel", () => {
  const inserted = assignStages("buyer", ["1. New Lead", "1b. Referred", "2. Contacted", "Deal Fell Through"]);
  const lead = inserted.phases.find((phase) => phase.id === "lead");
  assert.deepEqual(lead?.stages, ["1. New Lead", "1b. Referred", "2. Contacted"]);
  assert.deepEqual(inserted.phases.find((phase) => phase.kind === "lost")?.stages, ["Deal Fell Through"]);

  const unknown = assignStages("buyer", ["Alpha", "Beta"]);
  assert.equal(unknown.phases[0]?.kind, "other");
  assert.match(unknown.warnings[0] ?? "", /Other stages/);
});

test("aging uses a 7 day and 21 day line and skips terminal stages", () => {
  assert.equal(agingFor(7, "2. Contacted"), "fresh");
  assert.equal(agingFor(8, "2. Contacted"), "amber");
  assert.equal(agingFor(21, "7. Active Search"), "amber");
  assert.equal(agingFor(22, "7. Active Search"), "red");
  assert.equal(agingFor(40, "13. Closed"), "terminal");
  assert.equal(agingFor(40, "Fee Paid"), "terminal");
  assert.equal(daysSince(new Date(Date.now() - 3 * 86_400_000).toISOString(), Date.now()), 3);
});

test("money formatting stays readable for prices and fees", () => {
  assert.equal(formatMoney(240000, "price"), "$240k");
  assert.equal(formatMoney(1250000, "price"), "$1.25M");
  assert.equal(formatMoney(750, "fee"), "$750");
});

test("session tokens and the shared password check", () => {
  assert.equal(passwordsMatch("swiss-demo", "swiss-demo"), true);
  assert.equal(passwordsMatch("swiss-demo", "other"), false);
  const token = signSession("secret", Date.now() + 60_000);
  assert.equal(verifySession(token, "secret"), true);
  assert.equal(verifySession(token, "other"), false);
  assert.equal(verifySession(token.slice(0, -2) + "aa", "secret"), false);
  assert.equal(verifySession(signSession("secret", Date.now() - 1000), "secret"), false);
});

test("cross-site posts are rejected and login attempts are limited", () => {
  const blocked = new Request("https://pipeline.example/api/login", {
    method: "POST",
    headers: { origin: "https://evil.test", "x-forwarded-host": "pipeline.example" },
  });
  const allowed = new Request("https://pipeline.example/api/login", {
    method: "POST",
    headers: { origin: "https://pipeline.example", host: "pipeline.example" },
  });
  assert.equal(rejectsCrossSite(blocked), true);
  assert.equal(rejectsCrossSite(allowed), false);
  const buckets = new Map();
  const now = 1_000;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    assert.equal(allowAttempt(buckets, "ip", now), true);
  }
  assert.equal(allowAttempt(buckets, "ip", now), false);
});

test("live mode requires a password and a database, demo mode does not", () => {
  assert.equal(getConfig({}).kind, "demo");
  assert.equal(getConfig({ NOTION_TOKEN: "ntn_test" }).kind, "misconfigured");
  assert.equal(getConfig({ NOTION_TOKEN: "ntn_test", APP_PASSWORD: "pw", PIPELINE_SOURCE: "deals" }).kind, "misconfigured");
  assert.equal(getConfig({ NOTION_TOKEN: "ntn_test", APP_PASSWORD: "pw" }).kind, "live");
  const live = getConfig({
    NOTION_TOKEN: "ntn_test",
    APP_PASSWORD: "pw",
    DEAL_DATASOURCE_ID: "collection://66b3b235-5da7-4905-9a5e-211c5505f844",
  });
  assert.equal(live.kind, "live");
  if (live.kind === "live") assert.equal(live.dealId?.startsWith("collection://"), true);
});

test("Notion stage writes follow status or select, and fee formulas are read as numbers", () => {
  assert.deepEqual(stageWriteBody("Buyer Stage", "status", "7. Active Search"), {
    "Buyer Stage": { status: { name: "7. Active Search" } },
  });
  assert.deepEqual(stageWriteBody("Stage", "select", "Vetting"), {
    Stage: { select: { name: "Vetting" } },
  });
  assert.throws(() => stageWriteBody("Stage", "rich_text", "Vetting"));
  assert.deepEqual(anyOfFilter("Deal Type", "select", ["Buyer", "Dual / Both Sides"]), {
    or: [
      { property: "Deal Type", select: { equals: "Buyer" } },
      { property: "Deal Type", select: { equals: "Dual / Both Sides" } },
    ],
  });
  assert.equal(asPercent(0.4), 40);
  assert.equal(asPercent(40), 40);
  assert.equal(
    readNumber({ type: "formula", formula: { type: "number", number: 750 } }),
    750,
  );

  const schema = parseSchema({
    properties: {
      "Buyer Stage": {
        id: "stage",
        name: "Buyer Stage",
        type: "status",
        status: {
          options: [
            { id: "a", name: "1. New Lead", color: "gray" },
            { id: "b", name: "2. Contacted", color: "blue" },
          ],
          groups: [],
        },
      },
    },
  });
  assert.deepEqual(
    schema.properties[0]?.options.map((option) => option.name),
    ["1. New Lead", "2. Contacted"],
  );

  const deal = parseDeal(
    {
      object: "page",
      id: "page-1",
      url: "https://www.notion.so/page-1",
      last_edited_time: "2026-11-01T15:00:00.000Z",
      properties: {
        "Deal Name": { type: "title", title: [{ plain_text: "Sample Buyer" }] },
        "Buyer Stage": { type: "status", status: { id: "a", name: "2. Contacted", color: "blue" } },
        Price: { type: "number", number: 240000 },
        "Est. GCI": { type: "formula", formula: { type: "number", number: 6000 } },
        "Probability %": { type: "number", number: 0.25 },
        "Deal Type": { type: "select", select: { name: "Buyer" } },
      },
    },
    {
      name: schema.properties[0],
      stage: schema.properties[0]!,
      value: { name: "Price", id: "price", type: "number", options: [] },
      gci: { name: "Est. GCI", id: "gci", type: "formula", options: [] },
      probability: { name: "Probability %", id: "prob", type: "number", options: [] },
      dealType: { name: "Deal Type", id: "type", type: "select", options: [] },
    },
    () => undefined,
  );
  assert.equal(deal?.stage, "2. Contacted");
  assert.equal(deal?.value, 240000);
  assert.equal(deal?.gci, 6000);
  assert.equal(deal?.probability, 25);
  assert.equal(normalizeDataSourceId("collection://66b3b2355da749059a5e211c5505f844"), "66b3b235-5da7-4905-9a5e-211c5505f844");
});

test("sample drags stay in memory until the board is reset", () => {
  resetDemoStore();
  moveDemoDeal("buyer", "b1", "3. Consult Scheduled");
  assert.equal(getDemoDeals("buyer").find((deal) => deal.id === "b1")?.stage, "3. Consult Scheduled");
  resetDemoStore();
  assert.equal(getDemoDeals("buyer").find((deal) => deal.id === "b1")?.stage, "1. New Lead");
});

function viewFor(pipeline: PipelineId, now: number) {
  const bundle: PipelineBundle = {
    pipeline,
    mode: "demo",
    stageNames: demoStageNames(pipeline),
    deals: demoDeals(pipeline, now),
    stageProperty: pipeline === "pm" ? "Stage" : "Buyer Stage",
    valueKind: pipeline === "pm" ? "fee" : "price",
    warnings: [],
    fetchedAt: new Date(now).toISOString(),
  };
  return buildView(bundle, now);
}
