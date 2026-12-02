import { createHash } from "crypto";
import { fieldValue, type ContactProfile } from "./profile";

export type CalendarEvent = {
  uid: string;
  title: string;
  start: string;
  description: string;
};

const HORIZON_MS = 14 * 86_400_000;
const LOOKBACK_MS = 24 * 60 * 60 * 1000;

export function parseIcs(text: string, now: number): CalendarEvent[] {
  const unfolded = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const events: CalendarEvent[] = [];
  blocks.forEach((block, index) => {
    const body = block.split(/END:VEVENT/i)[0] ?? "";
    const lines = body.split("\n").map((line) => line.trim()).filter(Boolean);
    const record = new Map<string, { params: string; value: string }>();
    for (const line of lines) {
      const split = line.indexOf(":");
      if (split <= 0) continue;
      const left = line.slice(0, split);
      const value = unescapeText(line.slice(split + 1));
      const [name, ...params] = left.split(";");
      record.set((name ?? "").toUpperCase(), { params: params.join(";"), value });
    }
    const startRaw = record.get("DTSTART");
    if (!startRaw) return;
    const start = parseIcsInstant(startRaw.value);
    if (start == null) return;
    const rule = record.get("RRULE")?.value;
    const occurrences = rule ? expandRule(start, rule, now) : [start];
    if (!occurrences) return;
    const title = record.get("SUMMARY")?.value?.trim() || "Busy";
    const description = record.get("DESCRIPTION")?.value ?? "";
    const uid = record.get("UID")?.value || `event-${index}`;
    for (const when of occurrences) {
      events.push({ uid: `${uid}:${when}`, title, start: new Date(when).toISOString(), description });
    }
  });
  return events.sort((a, b) => a.start.localeCompare(b.start));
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

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}

function parseIcsInstant(value: string): number | null {
  const date = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (date) return Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]));
  const stamp = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/.exec(value);
  if (!stamp) return null;
  return Date.UTC(Number(stamp[1]), Number(stamp[2]) - 1, Number(stamp[3]), Number(stamp[4]), Number(stamp[5]), Number(stamp[6]));
}

function expandRule(start: number, rule: string, now: number): number[] | null {
  const parts = new Map(rule.split(";").map((part) => {
    const [key, value] = part.split("=");
    return [(key ?? "").toUpperCase(), value ?? ""] as const;
  }));
  const freq = parts.get("FREQ")?.toUpperCase();
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY" && freq !== "YEARLY") return null;
  const interval = Number(parts.get("INTERVAL") || "1");
  if (!Number.isInteger(interval) || interval < 1 || interval > 365) return null;
  const count = parts.get("COUNT") ? Number(parts.get("COUNT")) : null;
  if (count != null && (!Number.isInteger(count) || count < 1)) return null;
  const untilRaw = parts.get("UNTIL");
  const until = untilRaw ? parseIcsInstant(untilRaw) : null;
  if (untilRaw && until == null) return null;
  const floor = now - LOOKBACK_MS;
  const horizon = now + HORIZON_MS;
  const occurrences: number[] = [];
  for (let index = 0; index < 4000; index += 1) {
    if (count != null && index >= count) break;
    const when = addInterval(start, freq, interval * index);
    if (until != null && when > until) break;
    if (when > horizon) break;
    if (when >= floor) occurrences.push(when);
  }
  return occurrences;
}

function addInterval(start: number, freq: string, steps: number): number {
  const date = new Date(start);
  if (freq === "DAILY") return start + steps * 86_400_000;
  if (freq === "WEEKLY") return start + steps * 7 * 86_400_000;
  if (freq === "MONTHLY") {
    const next = new Date(date.getTime());
    next.setUTCMonth(next.getUTCMonth() + steps);
    return next.getTime();
  }
  const next = new Date(date.getTime());
  next.setUTCFullYear(next.getUTCFullYear() + steps);
  return next.getTime();
}
