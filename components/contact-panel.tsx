"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProfileField } from "@/lib/profile";
import { TOUCH_DIRECTIONS, TOUCH_OUTCOMES, type Touchpoint } from "@/lib/touchpoints";

type Detail = {
  profile: {
    id: string;
    name: string;
    notionUrl: string | null;
    stage: string;
    funnelType: string | null;
    fields: ProfileField[];
    warnings: string[];
  };
  touchpoints: Touchpoint[];
  touchWarning?: string;
  intakeKinds: Array<"buyer" | "seller">;
  intakeWarning?: string;
  events: Array<{ uid: string; title: string; start: string }>;
  calendarHint: string | null;
  calendarWarning: string | null;
  greeting: string;
};

const GROUPS: Array<{ title: string; ids: string[] }> = [
  { title: "How to reach them", ids: ["phone", "altPhone", "email", "altEmail", "preferredMethod", "bestTime", "doNotEmail", "doNotText"] },
  { title: "Where they stand", ids: ["tier", "leadStatus", "leadSource", "referredBy", "cadence", "nextFollowUp", "lastContact"] },
  { title: "Life", ids: ["preferredName", "firstName", "lastName", "birthday", "weddingAnniversary", "spouseName", "spouseBirthday", "spouseContact", "kids", "kid1Birthday", "kid2Birthday", "kid3Birthday", "pets", "hobbies", "gifts", "restaurant", "personalNotes", "occupation", "employer", "company", "city", "mailingAddress", "homeAnniversary", "tags", "contactType", "name"] },
];

export function ContactPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [saving, setSaving] = useState(false);

  function load(current = id) {
    setError(undefined);
    return fetch(`/api/contacts/${encodeURIComponent(current)}`, { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as Detail & { error?: string };
        if (!response.ok) throw new Error(payload.error || "The contact could not be opened.");
        return payload;
      })
      .then((payload) => {
        setDetail(payload);
        setDraft(Object.fromEntries(payload.profile.fields.map((field) => [field.id, field.value])));
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "The contact could not be opened."));
  }

  useEffect(() => {
    let cancelled = false;
    const handle = window.setTimeout(() => {
      if (!cancelled) void load();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
    // load closes over id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function save() {
    if (!detail) return;
    const changes: Record<string, string> = {};
    for (const field of detail.profile.fields) {
      if (field.missing) continue;
      const next = draft[field.id] ?? "";
      if (next !== field.value) changes[field.id] = next;
    }
    if (Object.keys(changes).length === 0) {
      setNote("Nothing changed.");
      return;
    }
    setSaving(true);
    setNote(undefined);
    try {
      const payload = await send<{ warnings?: string[] }>(`/api/contacts/${encodeURIComponent(id)}`, "PATCH", { changes });
      setNote(payload.warnings?.length ? payload.warnings.join(" ") : "Saved to the contact.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The contact was not saved.");
    } finally {
      setSaving(false);
    }
  }

  async function logTouch(form: FormData) {
    setSaving(true);
    setError(undefined);
    try {
      const payload = await send<{ warning?: string }>(`/api/contacts/${encodeURIComponent(id)}/touch`, "POST", {
        date: String(form.get("date") ?? ""),
        direction: String(form.get("direction") ?? ""),
        outcome: String(form.get("outcome") ?? ""),
        nextStep: String(form.get("nextStep") ?? ""),
        nextFollowUp: String(form.get("nextFollowUp") ?? ""),
        tidbit: String(form.get("tidbit") ?? ""),
      });
      setNote(payload.warning || "Touch logged. Last contact and the next follow-up were updated.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The touch was not logged.");
    } finally {
      setSaving(false);
    }
  }

  async function copyIntake(kind: "buyer" | "seller") {
    try {
      const payload = await send<{ url: string; warning?: string }>(`/api/contacts/${encodeURIComponent(id)}/intake-link`, "POST", {});
      const url = payload.url;
      try {
        await navigator.clipboard.writeText(url);
        setNote(payload.warning ? `${payload.warning} ${kind === "seller" ? "Seller" : "Buyer"} intake link copied.` : `${kind === "seller" ? "Seller" : "Buyer"} intake link copied.`);
      } catch {
        setNote(url);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The intake link was not created.");
    }
  }

  const fields = detail?.profile.fields ?? [];
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l-4 border-[#C9A227] bg-[#F4F0E6] shadow-2xl">
      <div className="flex items-start justify-between gap-3 bg-[#0B2545] px-4 py-3 text-white">
        <div>
          <p className="text-xs tracking-[0.14em] text-[#E6C35C]">CONTACT</p>
          <h2 className="text-xl font-semibold">{detail?.profile.name ?? "Opening…"}</h2>
          <p className="text-xs text-white/70">
            {detail?.profile.funnelType || "No funnel type"}
            {detail?.profile.stage ? ` · ${detail.profile.stage}` : ""}
          </p>
        </div>
        <Button type="button" variant="header" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-28">
        {error ? <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]">{error}</p> : null}
        {note ? <p className="rounded-xl bg-white px-3 py-2 text-sm text-[#0B2545]">{note}</p> : null}
        {detail?.profile.warnings.length ? (
          <p className="rounded-xl bg-[#FFF8E8] px-3 py-2 text-xs leading-5 text-[#0B2545]/80">{detail.profile.warnings.slice(0, 3).join(" ")}</p>
        ) : null}
        {!detail ? <p className="text-sm text-[#0B2545]/70">Opening the record…</p> : null}
        {detail ? (
          <>
            <section className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => void copyIntake("buyer")}>
                Copy buyer intake link
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void copyIntake("seller")}>
                Copy seller intake link
              </Button>
              <p className="w-full text-xs text-[#0B2545]/70">
                {detail.intakeKinds.length ? `Submitted: ${detail.intakeKinds.join(", ")}.` : "No intake submitted yet."}
                {detail.intakeWarning ? ` ${detail.intakeWarning}` : ""}
              </p>
            </section>
            {GROUPS.map((group) => (
              <section key={group.title} className="rounded-2xl bg-white p-3">
                <h3 className="text-sm font-semibold">{group.title}</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {group.ids.map((fieldId) => {
                    const field = fields.find((item) => item.id === fieldId);
                    if (!field) return null;
                    return (
                      <label key={field.id} className="block text-xs text-[#0B2545]/70">
                        {field.label}
                        <FieldControl field={field} value={draft[field.id] ?? ""} onChange={(value) => setDraft((current) => ({ ...current, [field.id]: value }))} />
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
            <section className="rounded-2xl bg-white p-3">
              <h3 className="text-sm font-semibold">Touchpoints</h3>
              {detail.touchWarning ? <p className="mt-1 text-xs text-[#0B2545]/70">{detail.touchWarning}</p> : null}
              <ul className="mt-2 flex flex-col gap-2">
                {detail.touchpoints.length === 0 ? <li className="text-sm text-[#0B2545]/60">No touches yet.</li> : null}
                {detail.touchpoints.map((touch) => (
                  <li key={touch.id} className="rounded-xl bg-[#F4F0E6] px-3 py-2 text-sm">
                    <span className="font-semibold">{touch.date || "No date"} · {touch.direction} · {touch.outcome}</span>
                    {touch.nextStep ? <span className="mt-1 block text-xs">Next: {touch.nextStep}</span> : null}
                    {touch.tidbit ? <span className="mt-1 block text-xs text-[#0B2545]/70">{touch.tidbit}</span> : null}
                  </li>
                ))}
              </ul>
              <form
                className="mt-3 grid gap-2 sm:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void logTouch(new FormData(event.currentTarget));
                  event.currentTarget.reset();
                }}
              >
                <label className="text-xs text-[#0B2545]/70">Date<Input name="date" type="date" required /></label>
                <label className="text-xs text-[#0B2545]/70">
                  Direction
                  <select name="direction" className="mt-1 h-10 w-full rounded-lg border border-[#0B2545]/15 px-2 text-sm" defaultValue="Outbound">
                    {TOUCH_DIRECTIONS.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="text-xs text-[#0B2545]/70">
                  Outcome
                  <select name="outcome" className="mt-1 h-10 w-full rounded-lg border border-[#0B2545]/15 px-2 text-sm" defaultValue="Connected">
                    {TOUCH_OUTCOMES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="text-xs text-[#0B2545]/70">Next follow-up<Input name="nextFollowUp" type="date" /></label>
                <label className="text-xs text-[#0B2545]/70 sm:col-span-2">Next step<Input name="nextStep" /></label>
                <label className="text-xs text-[#0B2545]/70 sm:col-span-2">Tidbit<Input name="tidbit" /></label>
                <Button type="submit" size="sm" disabled={saving}>Log touch</Button>
              </form>
            </section>
            <section className="rounded-2xl bg-white p-3">
              <h3 className="text-sm font-semibold">Calendar</h3>
              {detail.calendarHint ? <p className="mt-1 text-xs leading-5 text-[#0B2545]/70">{detail.calendarHint}</p> : null}
              {detail.calendarWarning ? <p className="mt-1 text-xs text-[#C2413B]">{detail.calendarWarning}</p> : null}
              {detail.events.length === 0 && !detail.calendarHint ? <p className="mt-1 text-sm text-[#0B2545]/60">No events in the next 14 days match this name or email.</p> : null}
              <ul className="mt-2 flex flex-col gap-1">
                {detail.events.map((event) => (
                  <li key={event.uid} className="text-sm">{event.start.slice(0, 16).replace("T", " ")} · {event.title}</li>
                ))}
              </ul>
            </section>
            {detail.profile.notionUrl ? (
              <a className="text-sm font-semibold text-[#0B2545] underline" href={detail.profile.notionUrl} target="_blank" rel="noreferrer">Open in Notion</a>
            ) : null}
          </>
        ) : null}
      </div>
    </aside>
  );
}

function FieldControl({ field, value, onChange }: { field: ProfileField; value: string; onChange: (value: string) => void }) {
  if (field.missing) return <span className="mt-1 block text-xs text-[#0B2545]/50">Not on this database</span>;
  if (field.kind === "checkbox") {
    return (
      <input
        className="mt-2 block h-4 w-4"
        type="checkbox"
        checked={value === "yes" || value === "true"}
        onChange={(event) => onChange(event.target.checked ? "yes" : "no")}
      />
    );
  }
  if ((field.kind === "select" || field.kind === "status" || field.kind === "multi") && field.options.length > 0 && field.options.length <= 16) {
    if (field.kind === "multi") {
      const selected = new Set(value.split("|").map((item) => item.trim()).filter(Boolean));
      return (
        <span className="mt-1 flex flex-col gap-1 text-sm text-[#0B2545]">
          {field.options.map((option) => (
            <label key={option} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.has(option)}
                onChange={(event) => {
                  if (event.target.checked) selected.add(option);
                  else selected.delete(option);
                  onChange([...selected].join(" | "));
                }}
              />
              {option}
            </label>
          ))}
        </span>
      );
    }
    return (
      <select className="mt-1 h-10 w-full rounded-lg border border-[#0B2545]/15 bg-white px-2 text-sm text-[#0B2545]" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Blank</option>
        {field.options.map((option) => <option key={option}>{option}</option>)}
      </select>
    );
  }
  return (
    <Input
      className="mt-1"
      type={field.kind === "date" ? "date" : field.kind === "email" ? "email" : "text"}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

async function send<T>(path: string, method: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(payload.error || "The request failed.");
  return payload as T;
}
