import assert from "node:assert/strict";
import { test } from "node:test";
import { EMAIL_SIGNATURE, EMAIL_TEMPLATES, renderTemplate } from "../lib/email-templates";
import { buildEmailQueue, gmailComposeUrl } from "../lib/email-queue";
import { mapIntakeAnswers } from "../lib/intake";
import { matchingEvents, parseIcs } from "../lib/ics";
import type { NotionSchema } from "../lib/notion-map";
import { blankProfile, fieldDef, filterDirectory, nextAnnual, propertyName, setField, upcomingOccasions, directoryRow, type ContactProfile } from "../lib/profile";

const schema = (properties: NotionSchema["properties"]): NotionSchema => ({ properties });
const prop = (name: string, type: string, options: string[] = []): NotionSchema["properties"][number] => ({
  name,
  id: name,
  type,
  options: options.map((option) => ({ id: option, name: option })),
});

function person(id: string, name: string): ContactProfile {
  return blankProfile(id, name);
}

test("upcoming dates ignore the birth year and wrap the new year", () => {
  const today = "2026-12-20";
  assert.deepEqual(nextAnnual("1980-01-05", today), { date: "2027-01-05", daysUntil: 16 });
  assert.deepEqual(nextAnnual("1980-12-20", today), { date: "2026-12-20", daysUntil: 0 });
  assert.equal(nextAnnual("1980-12-19", today)?.daysUntil, 364);
  assert.deepEqual(nextAnnual("2000-02-29", "2027-02-01"), { date: "2027-02-28", daysUntil: 27 });

  const maria = person("c1", "Maria Alvarez");
  setField(maria, "birthday", "1988-01-05");
  setField(maria, "spouseBirthday", "1986-12-22");
  setField(maria, "kid1Birthday", "2019-02-01");
  setField(maria, "weddingAnniversary", "2014-12-25");
  setField(maria, "homeAnniversary", "2021-11-01");
  const occasions = upcomingOccasions([maria], today, 30);
  assert.deepEqual(
    occasions.map((item) => item.label),
    ["Spouse birthday", "Wedding anniversary", "Birthday"],
  );
  assert.equal(occasions.some((item) => item.label === "Kid 1 Birthday"), false);
  assert.equal(occasions.some((item) => item.label === "Home-purchase anniversary"), false);
});

test("the directory can filter an overdue follow-up", () => {
  const today = "2026-12-15";
  const tom = person("c2", "Tom Brooks");
  setField(tom, "nextFollowUp", "2026-12-10");
  setField(tom, "tier", "A");
  setField(tom, "leadStatus", "Active Client");
  setField(tom, "contactType", "Investor Buyer");
  const maria = person("c1", "Maria Alvarez");
  setField(maria, "nextFollowUp", "2026-12-20");
  setField(maria, "tier", "B");
  const rows = [tom, maria].map((profile) => directoryRow(profile, today));
  assert.deepEqual(filterDirectory(rows, { overdue: true }).map((row) => row.name), ["Tom Brooks"]);
  assert.deepEqual(filterDirectory(rows, { tier: "B" }).map((row) => row.name), ["Maria Alvarez"]);
  assert.deepEqual(filterDirectory(rows, { q: "investor" }).map((row) => row.name), ["Tom Brooks"]);
});

test("email drafts use the preferred name, skip Do Not Email, and never send", () => {
  const today = "2026-12-15";
  const maria = person("c1", "Maria Alvarez");
  setField(maria, "preferredName", "Mari");
  setField(maria, "email", "maria.alvarez.example@example.com");
  setField(maria, "birthday", "1988-12-20");
  const elena = person("c8", "Elena Ruiz");
  setField(elena, "email", "elena.ruiz.example@example.com");
  setField(elena, "doNotEmail", "yes");
  setField(elena, "birthday", "1991-12-16");
  const quiet = person("c9", "No Email");
  setField(quiet, "birthday", "1990-12-16");
  const closed = person("c5", "Erik Larsen");
  closed.stage = "13. Closed";
  setField(closed, "email", "erik.larsen.example@example.com");
  setField(closed, "firstName", "Erik");
  const fresh = person("c7", "Jordan Novak");
  setField(fresh, "email", "jordan.novak.example@example.com");
  setField(fresh, "leadStatus", "New Lead");
  setField(fresh, "firstName", "Jordan");
  const late = person("c2", "Tom Brooks");
  setField(late, "email", "tom.brooks.example@example.com");
  setField(late, "nextFollowUp", "2026-12-01");
  setField(late, "firstName", "Tom");
  const dueToday = person("c3", "Lily Chen");
  setField(dueToday, "email", "lily.chen.example@example.com");
  setField(dueToday, "nextFollowUp", today);

  const drafts = buildEmailQueue([maria, elena, quiet, closed, fresh, late, dueToday], today);
  assert.equal(drafts.some((draft) => draft.name === "Elena Ruiz"), false);
  assert.equal(drafts.some((draft) => draft.name === "No Email"), false);
  assert.equal(drafts.some((draft) => draft.contactId === "c3"), false);
  const birthday = drafts.find((draft) => draft.contactId === "c1");
  assert.equal(birthday?.subject, "Happy birthday, Mari");
  assert.equal(birthday?.body.endsWith(EMAIL_SIGNATURE), true);
  assert.equal(drafts.some((draft) => draft.template === "post-close" && draft.contactId === "c5"), true);
  assert.equal(drafts.some((draft) => draft.template === "new-lead" && draft.to.includes("jordan")), true);
  assert.equal(drafts.some((draft) => draft.template === "overdue" && draft.contactId === "c2"), true);
  assert.equal(drafts.every((draft) => draft.gmailUrl.startsWith("https://mail.google.com/mail/?")), true);
  const rendered = renderTemplate(EMAIL_TEMPLATES[0]!, { firstName: "Mari" });
  assert.equal(rendered.body.includes(EMAIL_SIGNATURE), true);
  assert.equal(gmailComposeUrl("a@example.com", "Hello Mari", "Line one").includes("Hello+Mari") || gmailComposeUrl("a@example.com", "Hello Mari", "Line one").includes("Hello%20Mari"), true);
});

test("intake answers map by case-insensitive name and type, and skip the funnel", () => {
  const intake = schema([
    prop("Name", "title"),
    prop("1031 status", "select", ["Not a 1031", "In a 1031"]),
    prop("Bigger Plan", "rich_text"),
    prop("Buyer Priorities (Top 3)", "multi_select", ["Cash flow", "Neighborhood"]),
    prop("Units", "number"),
    prop("Agreement / Consent Signed", "checkbox"),
    prop("Contact", "relation"),
    prop("Lead Status", "status", ["New Lead"]),
    prop("Funnel Stage", "select", ["1. New Lead"]),
    prop("Mystery", "people"),
  ]);
  const mapped = mapIntakeAnswers(
    intake,
    "buyer",
    {
      exchange: "in a 1031",
      plan: "A few more duplexes, then stop.",
      priorities: "Cash flow, Not a real option",
      units: "3",
      areas: "Linden",
    },
    "contact-1",
    "Maria Alvarez",
  );
  assert.deepEqual(mapped.properties["1031 status"], { select: { name: "In a 1031" } });
  assert.deepEqual(mapped.properties["Bigger Plan"], { rich_text: [{ type: "text", text: { content: "A few more duplexes, then stop." } }] });
  assert.deepEqual(mapped.properties["Buyer Priorities (Top 3)"], { multi_select: [{ name: "Cash flow" }] });
  assert.deepEqual(mapped.properties.Units, { number: 3 });
  assert.deepEqual(mapped.properties["Agreement / Consent Signed"], { checkbox: true });
  assert.deepEqual(mapped.properties.Contact, { relation: [{ id: "contact-1" }] });
  assert.equal(mapped.properties["Lead Status"], undefined);
  assert.equal(mapped.properties["Funnel Stage"], undefined);
  assert.equal("Mystery" in mapped.properties, false);
  assert.equal(mapped.warnings.some((warning) => warning.includes("Target Areas")), false);
});

test("calendar events in the next 14 days match a name or email and skip bad recurrence", () => {
  const now = Date.parse("2026-12-15T17:00:00.000Z");
  const text = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:call-1",
    "DTSTART:20261216T150000Z",
    "SUMMARY:Call Maria Alvarez",
    "DESCRIPTION:Talk duplexes",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:week-1",
    "DTSTART:20261201T150000Z",
    "RRULE:FREQ=WEEKLY;INTERVAL=1",
    "SUMMARY:Team huddle",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:bad-1",
    "DTSTART:not-a-date",
    "SUMMARY:Skip me",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:bad-2",
    "DTSTART:20261216T150000Z",
    "RRULE:FREQ=HOURLY",
    "SUMMARY:Skip hourly",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:mail-1",
    "DTSTART:20261218T150000Z",
    "SUMMARY:Note",
    "DESCRIPTION:Reply to maria.alvarez.example@example.com",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");
  const events = parseIcs(text, now);
  assert.equal(events.some((event) => event.title === "Skip me"), false);
  assert.equal(events.some((event) => event.title === "Skip hourly"), false);
  assert.equal(events.some((event) => event.title === "Call Maria Alvarez"), true);
  assert.equal(events.some((event) => event.title === "Team huddle" && event.start.startsWith("2026-12-15")), true);
  assert.equal(events.some((event) => event.title === "Team huddle" && event.start.startsWith("2026-12-22")), true);
  assert.equal(events.some((event) => event.title === "Team huddle" && event.start.startsWith("2026-12-08")), false);
  const maria = person("c1", "Maria Alvarez");
  setField(maria, "email", "maria.alvarez.example@example.com");
  const matches = matchingEvents(events, maria);
  assert.equal(matches.some((event) => event.title === "Call Maria Alvarez"), true);
  assert.equal(matches.some((event) => event.title === "Note"), true);
  assert.equal(matches.some((event) => event.title === "Team huddle"), false);
});

test("a 2024 recurring feed only shows occurrences in the next 14 days", () => {
  const now = Date.parse("2026-12-02T20:00:00.000Z");
  const text = [
    "BEGIN:VCALENDAR",
    "BEGIN:VTIMEZONE",
    "TZID:America/New_York",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    "UID:weekly-2024",
    "DTSTART;TZID=America/New_York:20240102T100000",
    "RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=TU",
    "SUMMARY:Tuesday pipeline",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:weekly-exdate",
    "DTSTART;TZID=America/New_York:20240102T100000",
    "RRULE:FREQ=WEEKLY;BYDAY=TU",
    "EXDATE;TZID=America/New_York:20261208T100000",
    "SUMMARY:Tuesday with a skip",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:weekly-moved",
    "DTSTART;TZID=America/New_York:20240102T100000",
    "RRULE:FREQ=WEEKLY;BYDAY=TU",
    "SUMMARY:Standing check-in",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:weekly-moved",
    "RECURRENCE-ID;TZID=America/New_York:20261208T100000",
    "DTSTART;TZID=America/New_York:20261209T110000",
    "SUMMARY:Moved check-in",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:weekly-cancelled",
    "DTSTART;TZID=America/New_York:20240102T100000",
    "RRULE:FREQ=WEEKLY;BYDAY=TU",
    "SUMMARY:Sometimes cancelled",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:weekly-cancelled",
    "RECURRENCE-ID;TZID=America/New_York:20261208T100000",
    "DTSTART;TZID=America/New_York:20261208T100000",
    "STATUS:CANCELLED",
    "SUMMARY:Sometimes cancelled",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:all-day",
    "DTSTART;VALUE=DATE:20261210",
    "SUMMARY:Inspection day",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:old-one-off",
    "DTSTART:20240315T150000Z",
    "SUMMARY:Old closing",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:cancelled-one-off",
    "DTSTART;TZID=America/New_York:20261204T090000",
    "STATUS:CANCELLED",
    "SUMMARY:Cancelled showing",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:monthly-rent",
    "DTSTART;TZID=America/New_York:20240110T090000",
    "RRULE:FREQ=MONTHLY;BYMONTHDAY=10",
    "SUMMARY:Rent review",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");
  const events = parseIcs(text, now);
  assert.equal(events.some((event) => event.start.startsWith("2024")), false);
  assert.equal(events.some((event) => event.title === "Old closing"), false);
  assert.equal(events.some((event) => event.title === "Cancelled showing"), false);
  const tuesdays = events.filter((event) => event.title === "Tuesday pipeline").map((event) => event.start);
  assert.deepEqual(tuesdays, ["2026-12-08T15:00:00.000Z", "2026-12-15T15:00:00.000Z"]);
  assert.deepEqual(
    events.filter((event) => event.title === "Tuesday with a skip").map((event) => event.start),
    ["2026-12-15T15:00:00.000Z"],
  );
  assert.equal(events.some((event) => event.title === "Standing check-in" && event.start.startsWith("2026-12-08")), false);
  assert.equal(events.some((event) => event.title === "Moved check-in" && event.start === "2026-12-09T16:00:00.000Z"), true);
  assert.equal(events.some((event) => event.title === "Sometimes cancelled" && event.start.startsWith("2026-12-08")), false);
  assert.equal(events.some((event) => event.title === "Sometimes cancelled" && event.start.startsWith("2026-12-15")), true);
  assert.equal(events.some((event) => event.title === "Inspection day" && event.start === "2026-12-10T05:00:00.000Z"), true);
  assert.deepEqual(
    events.filter((event) => event.title === "Rent review").map((event) => event.start),
    ["2026-12-10T14:00:00.000Z"],
  );
  for (const event of events) {
    const start = Date.parse(event.start);
    assert.ok(start >= Date.parse("2026-12-02T05:00:00.000Z") && start <= now + 14 * 86_400_000);
  }
});

test("contact field names stay overridable", () => {
  const phone = fieldDef("phone");
  const follow = fieldDef("nextFollowUp");
  assert.ok(phone && follow);
  assert.equal(propertyName(phone, {}), "Mobile Phone");
  assert.equal(propertyName(follow, { NEXT_FOLLOW_UP_PROP: "Follow up" }), "Follow up");
});
