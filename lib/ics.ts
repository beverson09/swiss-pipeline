import { createHash } from "crypto";
import { zonedParts } from "./calendar";
import { fieldValue, type ContactProfile } from "./profile";

export type CalendarEvent = {
  uid: string;
  title: string;
  start: string;
  description: string;
};

const ZONE = "America/New_York";
const DAY_MS = 86_400_000;
const HORIZON_MS = 14 * DAY_MS;
const MAX_EVENTS = 400;
const MAX_PER_SERIES = 40;

type Wall = { y: number; m: number; d: number; h: number; min: number; s: number; zone: string; allDay: boolean };

type RawEvent = {
  uid: string;
  summary: string;
  description: string;
  status: string;
  rrule: string | null;
  start: Wall | null;
  recurrenceId: number | null;
  exdates: number[];
  rdates: number[];
};

export function parseIcs(text: string, now: number): CalendarEvent[] {
  const window = windowBounds(now);
  const raws = parseEvents(text);
  const groups = new Map<string, RawEvent[]>();
  raws.forEach((event, index) => {
    const key = event.uid || `event-${index}`;
    const list = groups.get(key) ?? [];
    list.push(event);
    groups.set(key, list);
  });
  const events: CalendarEvent[] = [];
  for (const [uid, group] of groups) {
    if (events.length >= MAX_EVENTS) break;
    events.push(...expandGroup(uid, group, window));
  }
  return events
    .filter((event) => {
      const start = Date.parse(event.start);
      return start >= window.start && start <= window.end;
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
    .slice(0, MAX_EVENTS);
}

export function matchingEvents(events: CalendarEvent[], profile: ContactProfile): CalendarEvent[] {
  const email = fieldValue(profile, "email").trim().toLowerCase();
  const name = profile.name.trim().toLowerCase();
  return events.filter((event) => {
    const hay = `${event.title}\n${event.description}`.toLowerCase();
    if (email.includes("@") && hay.includes(email)) return true;
    return name.length >= 4 && hay.includes(name);
  });
}

export async function loadCalendarEvents(
  env: Record<string, string | undefined> = process.env,
  now = Date.now(),
): Promise<{ events: CalendarEvent[]; hint: string | null; warning: string | null }> {
  const url = env.GOOGLE_CALENDAR_ICS_URL?.trim() ?? "";
  if (!url) {
    return {
      events: [],
      hint: "To show your calendar, open Google Calendar, choose the calendar settings, and copy the secret address in iCal format into GOOGLE_CALENDAR_ICS_URL.",
      warning: null,
    };
  }
  if (!/^https:\/\//i.test(url)) {
    return { events: [], hint: null, warning: "The calendar address needs to be an https link." };
  }
  const key = createHash("sha256").update(url).digest("hex");
  const cached = calendarCache.get(key);
  if (cached && now - cached.at < 10 * 60 * 1000) {
    return { events: cached.events, hint: null, warning: null };
  }
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      return { events: [], hint: null, warning: "The calendar could not be read. Check the secret iCal address and try again." };
    }
    const events = parseIcs(await response.text(), now);
    calendarCache.set(key, { at: now, events });
    return { events, hint: null, warning: null };
  } catch {
    return { events: [], hint: null, warning: "The calendar could not be read. Check the secret iCal address and try again." };
  }
}

const calendarCache = new Map<string, { at: number; events: CalendarEvent[] }>();

function windowBounds(now: number): { start: number; end: number } {
  const { year, month, day } = zonedParts(now, ZONE);
  return { start: zonedWallToUtc(year, month, day, 0, 0, 0, ZONE), end: now + HORIZON_MS };
}

function expandGroup(uid: string, group: RawEvent[], window: { start: number; end: number }): CalendarEvent[] {
  const master = group.find((event) => event.rrule && event.recurrenceId == null) ?? group.find((event) => event.recurrenceId == null);
  const overrides = group.filter((event) => event.recurrenceId != null);
  if (master?.status === "CANCELLED") return [];
  const occurrences = new Map<number, { start: number; title: string; description: string }>();
  const remember = (start: number, title: string, description: string) => {
    if (start < window.start || start > window.end) return;
    occurrences.set(bucket(start), { start, title, description });
  };
  if (master?.rrule && master.start) {
    for (const start of expandRule(master.start, master.rrule, master.exdates, window)) {
      remember(start, master.summary, master.description);
    }
    for (const start of master.rdates) remember(start, master.summary, master.description);
  } else if (master?.start) {
    const start = wallToUtc(master.start);
    remember(start, master.summary, master.description);
  }
  for (const override of overrides) {
    if (override.recurrenceId != null) {
      for (const key of [...occurrences.keys()]) {
        if (Math.abs(key - bucket(override.recurrenceId)) <= 60_000) occurrences.delete(key);
      }
    }
    if (override.status === "CANCELLED" || !override.start) continue;
    remember(wallToUtc(override.start), override.summary || master?.summary || "Busy", override.description || master?.description || "");
  }
  return [...occurrences.values()].slice(0, MAX_PER_SERIES).map((event) => ({
    uid: `${uid}:${event.start}`,
    title: event.title,
    start: new Date(event.start).toISOString(),
    description: event.description,
  }));
}

function bucket(ms: number): number {
  return Math.round(ms / 60_000) * 60_000;
}

type Rule = {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: number | null;
  byday: Array<{ ord: number | null; day: number }>;
  bymonthday: number[];
  wkst: number;
};

function expandRule(start: Wall, ruleText: string, exdates: number[], window: { start: number; end: number }): number[] {
  const rule = parseRule(ruleText);
  if (!rule) return [];
  const produced: number[] = [];
  const excluded = (ms: number) => exdates.some((ex) => Math.abs(bucket(ex) - bucket(ms)) <= 60_000);
  const push = (wall: Wall, index: number) => {
    if (rule.count != null && index >= rule.count) return false;
    const ms = wallToUtc(wall);
    if (rule.until != null && ms > rule.until) return false;
    if (!excluded(ms) && ms >= window.start && ms <= window.end) produced.push(ms);
    return produced.length < MAX_PER_SERIES;
  };
  if (rule.freq === "DAILY") expandDaily(start, rule, window, push);
  else if (rule.freq === "WEEKLY") expandWeekly(start, rule, window, push);
  else if (rule.freq === "MONTHLY") expandMonthly(start, rule, window, push);
  else expandYearly(start, rule, window, push);
  return produced;
}

function expandDaily(start: Wall, rule: Rule, window: { start: number; end: number }, push: (wall: Wall, index: number) => boolean): void {
  const origin = civilDay(start);
  const first = civilDay(wallFromUtc(window.start, start.zone));
  const diff = first - origin;
  let index = Math.max(0, diff - (diff % rule.interval));
  if (rule.count != null && index >= rule.count) return;
  for (let step = 0; step < 20; step += 1) {
    const wall = addDays(start, index);
    const ms = wallToUtc(wall);
    if (ms > window.end && ms > (rule.until ?? window.end)) break;
    if (!push(wall, index / rule.interval)) break;
    index += rule.interval;
    if (rule.count != null && index / rule.interval >= rule.count) break;
  }
}

function expandWeekly(start: Wall, rule: Rule, window: { start: number; end: number }, push: (wall: Wall, index: number) => boolean): void {
  const days = (rule.byday.length ? rule.byday.filter((day) => day.ord == null) : [{ ord: null, day: weekday(start) }]).map((day) => day.day);
  const uniqueDays = [...new Set(days)].sort((a, b) => a - b);
  const startWeek = weekIndex(start, rule.wkst);
  const windowWeek = weekIndex(wallFromUtc(window.start, start.zone), rule.wkst);
  const weeksBetween = windowWeek - startWeek;
  let week = Math.max(0, weeksBetween - (weeksBetween % rule.interval) - rule.interval);
  let seen = countWeeklyBefore(start, rule, uniqueDays, week);
  if (rule.count != null && seen >= rule.count) return;
  for (let guard = 0; guard < 8; guard += 1) {
    for (const day of uniqueDays) {
      const wall = wallOnWeekday(start, week, day, rule.wkst);
      if (civilDay(wall) < civilDay(start)) continue;
      const ms = wallToUtc(wall);
      if (ms > window.end + 7 * DAY_MS) return;
      if (!push(wall, seen)) return;
      seen += 1;
      if (rule.count != null && seen >= rule.count) return;
    }
    week += rule.interval;
  }
}

function countWeeklyBefore(start: Wall, rule: Rule, days: number[], firstWeek: number): number {
  if (firstWeek <= 0) return 0;
  const weeks = Math.floor(firstWeek / rule.interval);
  let count = weeks * days.length;
  const opening = days.filter((day) => {
    const wall = wallOnWeekday(start, 0, day, rule.wkst);
    return civilDay(wall) < civilDay(start);
  }).length;
  count -= opening;
  return Math.max(0, count);
}

function expandMonthly(start: Wall, rule: Rule, window: { start: number; end: number }, push: (wall: Wall, index: number) => boolean): void {
  const windowWall = wallFromUtc(window.start, start.zone);
  const startIndex = start.y * 12 + (start.m - 1);
  const windowIndex = windowWall.y * 12 + (windowWall.m - 1);
  const delta = windowIndex - startIndex;
  let monthOffset = Math.max(0, delta - (delta % rule.interval) - rule.interval);
  let seen = Math.floor(monthOffset / rule.interval) * monthSlots(rule);
  if (rule.count != null && seen >= rule.count) return;
  for (let guard = 0; guard < 6; guard += 1) {
    for (const wall of monthOccurrences(start, monthOffset, rule)) {
      if (civilDay(wall) < civilDay(start)) continue;
      if (!push(wall, seen)) return;
      seen += 1;
      if (rule.count != null && seen >= rule.count) return;
    }
    monthOffset += rule.interval;
  }
}

function monthSlots(rule: Rule): number {
  if (rule.byday.some((day) => day.ord != null)) return rule.byday.length;
  if (rule.bymonthday.length) return rule.bymonthday.length;
  if (rule.byday.length) return rule.byday.length;
  return 1;
}

function monthOccurrences(start: Wall, monthOffset: number, rule: Rule): Wall[] {
  const cursor = addMonths(start, monthOffset);
  const out: Wall[] = [];
  if (rule.byday.some((day) => day.ord != null)) {
    for (const spec of rule.byday) {
      const day = nthWeekday(cursor.y, cursor.m, spec.day, spec.ord ?? 1);
      if (day) out.push({ ...cursor, d: day });
    }
    return out;
  }
  if (rule.bymonthday.length) {
    for (const day of rule.bymonthday) {
      if (day >= 1 && day <= daysInMonth(cursor.y, cursor.m)) out.push({ ...cursor, d: day });
    }
    return out;
  }
  if (rule.byday.length) {
    for (let day = 1; day <= daysInMonth(cursor.y, cursor.m); day += 1) {
      const probe = { ...cursor, d: day };
      if (rule.byday.some((spec) => spec.day === weekday(probe))) out.push(probe);
    }
    return out;
  }
  const day = Math.min(start.d, daysInMonth(cursor.y, cursor.m));
  if (day === start.d) out.push({ ...cursor, d: day });
  return out;
}

function expandYearly(start: Wall, rule: Rule, window: { start: number; end: number }, push: (wall: Wall, index: number) => boolean): void {
  const windowWall = wallFromUtc(Math.max(window.start, wallToUtc(start)), start.zone);
  let year = start.y + Math.max(0, windowWall.y - start.y - (rule.interval > 1 ? rule.interval : 0));
  year = start.y + Math.floor((year - start.y) / rule.interval) * rule.interval;
  let seen = Math.max(0, Math.floor((year - start.y) / rule.interval));
  if (rule.count != null && seen >= rule.count) return;
  for (let guard = 0; guard < 4; guard += 1) {
    const monthDay = rule.bymonthday[0] ?? start.d;
    if (monthDay <= daysInMonth(year, start.m)) {
      const wall = { ...start, y: year, d: monthDay };
      if (civilDay(wall) >= civilDay(start)) {
        if (!push(wall, seen)) return;
        seen += 1;
        if (rule.count != null && seen >= rule.count) return;
      }
    }
    year += rule.interval;
  }
}

function parseRule(text: string): Rule | null {
  const parts = new Map(text.split(";").map((part) => {
    const eq = part.indexOf("=");
    return [part.slice(0, eq).toUpperCase(), part.slice(eq + 1)] as const;
  }));
  const freq = parts.get("FREQ")?.toUpperCase();
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY" && freq !== "YEARLY") return null;
  const interval = Number(parts.get("INTERVAL") || "1");
  if (!Number.isInteger(interval) || interval < 1 || interval > 365) return null;
  const count = parts.get("COUNT") ? Number(parts.get("COUNT")) : null;
  if (count != null && (!Number.isInteger(count) || count < 1)) return null;
  const untilRaw = parts.get("UNTIL");
  const untilWall = untilRaw ? parseStamp(untilRaw, untilRaw.endsWith("Z") ? "" : "TZID=UTC") : null;
  const until = untilWall ? wallToUtc(untilWall) : null;
  if (untilRaw && until == null) return null;
  const byday = (parts.get("BYDAY") ?? "").split(",").filter(Boolean).map(parseByday).filter((day): day is { ord: number | null; day: number } => day != null);
  const bymonthday = (parts.get("BYMONTHDAY") ?? "").split(",").filter(Boolean).map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 31);
  const wkst = weekdayToken(parts.get("WKST") ?? "MO") ?? 1;
  return { freq, interval, count, until, byday, bymonthday, wkst };
}

function parseByday(token: string): { ord: number | null; day: number } | null {
  const match = /^([+-]?\d)?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(token.trim());
  if (!match) return null;
  const day = weekdayToken(match[2] ?? "");
  if (day == null) return null;
  return { ord: match[1] ? Number(match[1]) : null, day };
}

function weekdayToken(token: string): number | null {
  const index = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(token.toUpperCase());
  return index >= 0 ? index : null;
}

function parseEvents(text: string): RawEvent[] {
  const unfolded = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  return unfolded.split(/BEGIN:VEVENT/i).slice(1).map((block) => {
    const body = block.split(/END:VEVENT/i)[0] ?? "";
    const props: Array<{ name: string; params: string; value: string }> = [];
    for (const line of body.split("\n")) {
      const trimmed = line.trim();
      const split = trimmed.indexOf(":");
      if (split <= 0) continue;
      const left = trimmed.slice(0, split);
      const [name, ...params] = left.split(";");
      props.push({ name: (name ?? "").toUpperCase(), params: params.join(";"), value: unescapeText(trimmed.slice(split + 1)) });
    }
    const first = (name: string) => props.find((prop) => prop.name === name);
    const startProp = first("DTSTART");
    const recur = first("RECURRENCE-ID");
    const stampMs = (value: string, params: string) => {
      const wall = parseStamp(value, params);
      return wall ? wallToUtc(wall) : null;
    };
    const stamps = (name: string) => props.filter((prop) => prop.name === name).flatMap((prop) => prop.value.split(",").map((value) => stampMs(value.trim(), prop.params)).filter((ms): ms is number => ms != null));
    return {
      uid: first("UID")?.value ?? "",
      summary: first("SUMMARY")?.value?.trim() || "Busy",
      description: first("DESCRIPTION")?.value ?? "",
      status: first("STATUS")?.value?.toUpperCase() ?? "",
      rrule: first("RRULE")?.value ?? null,
      start: startProp ? parseStamp(startProp.value, startProp.params) : null,
      recurrenceId: recur ? stampMs(recur.value, recur.params) : null,
      exdates: stamps("EXDATE"),
      rdates: stamps("RDATE"),
    };
  });
}

function parseStamp(value: string, params: string): Wall | null {
  const tzid = /TZID=([^;]+)/i.exec(params)?.[1]?.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) {
    return { y: Number(dateOnly[1]), m: Number(dateOnly[2]), d: Number(dateOnly[3]), h: 0, min: 0, s: 0, zone: tzid || ZONE, allDay: true };
  }
  const stamp = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);
  if (!stamp) return null;
  const zone = stamp[7] === "Z" ? "UTC" : tzid || ZONE;
  return {
    y: Number(stamp[1]),
    m: Number(stamp[2]),
    d: Number(stamp[3]),
    h: Number(stamp[4]),
    min: Number(stamp[5]),
    s: Number(stamp[6]),
    zone,
    allDay: false,
  };
}

function wallToUtc(wall: Wall): number {
  return zonedWallToUtc(wall.y, wall.m, wall.d, wall.h, wall.min, wall.s, wall.zone);
}

function wallFromUtc(ms: number, zone: string): Wall {
  if (zone === "UTC") {
    const date = new Date(ms);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate(), h: date.getUTCHours(), min: date.getUTCMinutes(), s: date.getUTCSeconds(), zone, allDay: false };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { y: read("year"), m: read("month"), d: read("day"), h: read("hour") % 24, min: read("minute"), s: read("second"), zone, allDay: false };
}

function zonedWallToUtc(y: number, m: number, d: number, h: number, min: number, s: number, timeZone: string): number {
  if (timeZone === "UTC") return Date.UTC(y, m - 1, d, h, min, s);
  const desired = Date.UTC(y, m - 1, d, h, min, s);
  let utc = desired;
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const got = wallFromUtc(utc, timeZone);
      const gotMs = Date.UTC(got.y, got.m - 1, got.d, got.h, got.min, got.s);
      const diff = gotMs - desired;
      if (diff === 0) return utc;
      utc -= diff;
    }
  } catch {
    return desired;
  }
  return utc;
}

function addDays(wall: Wall, days: number): Wall {
  const next = new Date(Date.UTC(wall.y, wall.m - 1, wall.d + days));
  return { ...wall, y: next.getUTCFullYear(), m: next.getUTCMonth() + 1, d: next.getUTCDate() };
}

function addMonths(wall: Wall, months: number): Wall {
  const total = wall.y * 12 + (wall.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { ...wall, y, m, d: Math.min(wall.d, daysInMonth(y, m)) };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function civilDay(wall: Wall): number {
  return Math.round(Date.UTC(wall.y, wall.m - 1, wall.d) / DAY_MS);
}

function weekday(wall: Wall): number {
  return new Date(Date.UTC(wall.y, wall.m - 1, wall.d)).getUTCDay();
}

function weekIndex(wall: Wall, wkst: number): number {
  const offset = (weekday(wall) - wkst + 7) % 7;
  return Math.floor((civilDay(wall) - offset) / 7);
}

function wallOnWeekday(start: Wall, weekOffset: number, day: number, wkst: number): Wall {
  const startOffset = (weekday(start) - wkst + 7) % 7;
  const weekStart = addDays(start, -startOffset + weekOffset * 7);
  const dayOffset = (day - wkst + 7) % 7;
  return addDays(weekStart, dayOffset);
}

function nthWeekday(year: number, month: number, day: number, ord: number): number | null {
  if (ord > 0) {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const date = 1 + ((day - first + 7) % 7) + (ord - 1) * 7;
    return date <= daysInMonth(year, month) ? date : null;
  }
  const lastDate = daysInMonth(year, month);
  const last = new Date(Date.UTC(year, month - 1, lastDate)).getUTCDay();
  const date = lastDate - ((last - day + 7) % 7) + (ord + 1) * 7;
  return date >= 1 ? date : null;
}

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}
