import { calendarDay } from "./calendar";
import { getConfig } from "./config";
import {
  createDemoContact,
  demoIntakeKinds,
  demoProfile,
  demoProfiles,
  demoTouchpoints,
  ensureDemoToken,
  logDemoTouch,
  markDemoIntake,
  saveDemoProfile,
} from "./demo-crm";
import { findDemoByToken } from "./demo-store";
import { buildEmailQueue, type EmailDraft } from "./email-queue";
import { PipelineError } from "./errors";
import { validateAnswers, type IntakeKind } from "./intake";
import { loadCalendarEvents, matchingEvents, type CalendarEvent } from "./ics";
import {
  createLiveContact,
  createLiveTouchpoint,
  findLiveContactIdByToken,
  listLiveProfiles,
  liveIntakeState,
  liveProfile,
  liveTouchpoints,
  patchLiveProfile,
  writeLiveIntake,
} from "./notion-crm";
import { newPortalToken, portalRecord, rememberPortal } from "./runtime-state";
import { saveLivePortalToken } from "./notion";
import { directoryRow, filterDirectory, greetingName, upcomingOccasions, type ContactProfile, type DirectoryRow, type Occasion } from "./profile";
import { TOUCH_DIRECTIONS, TOUCH_OUTCOMES, type Touchpoint } from "./touchpoints";

export async function loadDirectory(query: { q?: string; type?: string; tier?: string; leadStatus?: string; overdue?: boolean } = {}): Promise<{
  today: string;
  contacts: DirectoryRow[];
  occasions: Occasion[];
  warnings: string[];
  choices: { types: string[]; tiers: string[]; statuses: string[] };
}> {
  const today = calendarDay(Date.now());
  const { profiles, warnings } = await allProfiles();
  const rows = profiles.map((profile) => directoryRow(profile, today));
  return {
    today,
    contacts: filterDirectory(rows, query),
    occasions: upcomingOccasions(profiles, today, 30),
    warnings,
    choices: {
      types: unique(rows.flatMap((row) => [...row.contactTypes, row.funnelType ?? ""])),
      tiers: unique(rows.map((row) => row.tier)),
      statuses: unique(rows.map((row) => row.leadStatus)),
    },
  };
}

export async function loadContact(id: string): Promise<{
  profile: ContactProfile;
  touchpoints: Touchpoint[];
  touchWarning?: string;
  intakeKinds: Array<"buyer" | "seller">;
  intakeWarning?: string;
  events: CalendarEvent[];
  calendarHint: string | null;
  calendarWarning: string | null;
  greeting: string;
}> {
  const profile = await oneProfile(id);
  const config = requireReady();
  const touches = config.kind === "demo" ? { touchpoints: demoTouchpoints(id) } : await liveTouchpoints(id);
  const intake = config.kind === "demo" ? { kinds: demoIntakeKinds(id) } : await liveIntakeState(id);
  const calendar = await loadCalendarEvents();
  return {
    profile,
    touchpoints: touches.touchpoints,
    touchWarning: "warning" in touches ? touches.warning : undefined,
    intakeKinds: intake.kinds,
    intakeWarning: "warning" in intake ? intake.warning : undefined,
    events: matchingEvents(calendar.events, profile),
    calendarHint: calendar.hint,
    calendarWarning: calendar.warning,
    greeting: greetingName(profile),
  };
}

export async function saveContact(id: string, changes: Record<string, string>): Promise<{ profile: ContactProfile; warnings: string[] }> {
  const clean = cleanChanges(changes);
  if (Object.keys(clean).length === 0) throw new PipelineError("Change a field before saving.");
  const config = requireReady();
  if (config.kind === "demo") return { profile: saveDemoProfile(id, clean), warnings: [] };
  const saved = await patchLiveProfile(id, clean);
  return { profile: await liveProfile(id), warnings: saved.warnings };
}

export async function addContact(input: unknown): Promise<ContactProfile> {
  const parsed = parseNewContact(input);
  const config = requireReady();
  if (config.kind === "demo") return createDemoContact(parsed);
  return createLiveContact(parsed);
}

export async function addTouch(id: string, input: unknown): Promise<{ touch: Touchpoint | null; warning?: string }> {
  const parsed = parseTouch(input);
  const config = requireReady();
  if (config.kind === "demo") return { touch: logDemoTouch(id, parsed) };
  const saved = await createLiveTouchpoint(id, parsed);
  return { touch: null, warning: saved.warning };
}

export async function intakeLink(id: string, origin: string): Promise<{ url: string; warning?: string }> {
  const profile = await oneProfile(id);
  let token = profile.portalToken ?? undefined;
  let warning: string | undefined;
  if (!token) {
    token = newPortalToken();
    const config = requireReady();
    if (config.kind === "demo") ensureDemoToken(id, token);
    else {
      const saved = await saveLivePortalToken(profile.funnelType === "Seller" ? "seller" : "buyer", id, token);
      warning = saved.warning;
    }
  }
  rememberPortal(token, profile.funnelType === "Seller" ? "seller" : "buyer", id);
  return { url: `${origin}/intake/${token}`, warning };
}

export async function loadIntakeForm(token: string): Promise<{ greeting: string; kind: IntakeKind; submitted: Array<"buyer" | "seller"> } | null> {
  const profile = await profileForToken(token);
  if (!profile) return null;
  const submitted = await intakeKindsFor(profile.id);
  const kind: IntakeKind = profile.funnelType?.toLowerCase() === "seller" ? "seller" : "buyer";
  return { greeting: greetingName(profile), kind, submitted };
}

export async function submitIntake(token: string, kind: IntakeKind, body: unknown): Promise<{ warnings: string[] }> {
  if (kind !== "buyer" && kind !== "seller") throw new PipelineError("Choose the buyer or seller questionnaire.");
  const profile = await profileForToken(token);
  if (!profile) throw new PipelineError("This intake link is not active.", 404);
  const parsed = validateAnswers(kind, body);
  if (parsed.error) throw new PipelineError(parsed.error);
  const when = calendarDay(Date.now());
  const config = requireReady();
  if (config.kind === "demo") {
    markDemoIntake(profile.id, kind);
    return { warnings: [] };
  }
  return writeLiveIntake(profile.id, profile.name, kind, parsed.answers, when);
}

export async function loadEmailQueue(): Promise<{ drafts: EmailDraft[]; generatedAt: string; sendsEmail: false }> {
  const today = calendarDay(Date.now());
  const { profiles } = await allProfiles();
  return { drafts: buildEmailQueue(profiles, today), generatedAt: new Date().toISOString(), sendsEmail: false };
}

export async function loadWeekCalendar(): Promise<{ events: CalendarEvent[]; hint: string | null; warning: string | null }> {
  return loadCalendarEvents();
}

async function allProfiles(): Promise<{ profiles: ContactProfile[]; warnings: string[] }> {
  const config = requireReady();
  if (config.kind === "demo") return { profiles: demoProfiles(), warnings: [] };
  return listLiveProfiles();
}

async function oneProfile(id: string): Promise<ContactProfile> {
  const config = requireReady();
  const profile = config.kind === "demo" ? demoProfile(id) : await liveProfile(id);
  if (!profile) throw new PipelineError("That contact is not in the book.", 404);
  return profile;
}

async function profileForToken(token: string): Promise<ContactProfile | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const config = requireReady();
  if (config.kind === "demo") {
    const found = findDemoByToken(token);
    return found ? demoProfile(found.deal.id) : null;
  }
  const remembered = portalRecord(token);
  if (remembered) return liveProfile(remembered.pageId);
  const id = await findLiveContactIdByToken(token);
  return id ? liveProfile(id) : null;
}

async function intakeKindsFor(id: string): Promise<Array<"buyer" | "seller">> {
  const config = requireReady();
  if (config.kind === "demo") return demoIntakeKinds(id);
  return (await liveIntakeState(id)).kinds;
}

function requireReady() {
  const config = getConfig();
  if (config.kind === "misconfigured") throw new PipelineError(config.message, 503);
  return config;
}

function cleanChanges(changes: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (typeof value !== "string") continue;
    if (value.length > 4000) throw new PipelineError("One of those fields is too long.");
    next[key] = value.trim();
  }
  return next;
}

function parseNewContact(input: unknown): { last: string; first: string; phone: string; email: string; type: "Buyer" | "Seller"; source: string } {
  if (!input || typeof input !== "object") throw new PipelineError("Send the new contact.");
  const body = input as Record<string, unknown>;
  const last = typeof body.last === "string" ? body.last.trim() : "";
  const first = typeof body.first === "string" ? body.first.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const source = typeof body.source === "string" ? body.source.trim() : "";
  const type = body.type === "Seller" ? "Seller" : body.type === "Buyer" ? "Buyer" : "";
  if (!last || !first) throw new PipelineError("Enter a first and last name.");
  if (last.length > 80 || first.length > 80) throw new PipelineError("That name is too long.");
  if (!type) throw new PipelineError("Choose Buyer or Seller.");
  if (email && !email.includes("@")) throw new PipelineError("That email does not look usable.");
  return { last, first, phone, email, type, source };
}

function parseTouch(input: unknown): { date: string; direction: string; outcome: string; nextStep: string; nextFollowUp: string; tidbit: string } {
  if (!input || typeof input !== "object") throw new PipelineError("Send the touch.");
  const body = input as Record<string, unknown>;
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const direction = typeof body.direction === "string" ? body.direction.trim() : "";
  const outcome = typeof body.outcome === "string" ? body.outcome.trim() : "";
  const nextStep = typeof body.nextStep === "string" ? body.nextStep.trim() : "";
  const nextFollowUp = typeof body.nextFollowUp === "string" ? body.nextFollowUp.trim() : "";
  const tidbit = typeof body.tidbit === "string" ? body.tidbit.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new PipelineError("Choose the date of the touch.");
  if (!TOUCH_DIRECTIONS.includes(direction as (typeof TOUCH_DIRECTIONS)[number])) throw new PipelineError("Choose inbound or outbound.");
  if (!TOUCH_OUTCOMES.includes(outcome as (typeof TOUCH_OUTCOMES)[number])) throw new PipelineError("Choose an outcome.");
  if (nextFollowUp && !/^\d{4}-\d{2}-\d{2}$/.test(nextFollowUp)) throw new PipelineError("The next follow-up needs a date.");
  if (tidbit.length > 2000 || nextStep.length > 500) throw new PipelineError("That note is too long.");
  return { date, direction, outcome, nextStep, nextFollowUp, tidbit };
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
