"use client";

import { useEffect, useState } from "react";
import { ContactPanel } from "@/components/contact-panel";
import { GateFrame } from "@/components/gate-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DirectoryRow, Occasion } from "@/lib/profile";

type Payload = {
  today: string;
  contacts: DirectoryRow[];
  occasions: Occasion[];
  warnings: string[];
  choices: { types: string[]; tiers: string[]; statuses: string[] };
};

export function PeopleScreen({ hasLogo }: { hasLogo: boolean }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [tier, setTier] = useState("");
  const [status, setStatus] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  function load() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (type) params.set("type", type);
    if (tier) params.set("tier", tier);
    if (status) params.set("status", status);
    if (overdue) params.set("overdue", "1");
    return fetch(`/api/people?${params.toString()}`, { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as Payload & { error?: string };
        if (!response.ok) throw new Error(payload.error || "People could not be loaded.");
        return payload;
      })
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "People could not be loaded."));
  }

  useEffect(() => {
    const handle = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(handle);
    // filters are the reload key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, type, tier, status, overdue]);

  return (
    <GateFrame hasLogo={hasLogo} kicker="PEOPLE" current="people">
      <p className="text-sm text-[#0B2545]/75">
        Birthdays and anniversaries in the next 30 days, then the whole book. The buyer and seller boards still hide CPA, lender, and contractor records.
      </p>
      {error ? <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]">{error}</p> : null}
      {data?.warnings.length ? <p className="rounded-xl bg-[#FFF8E8] px-3 py-2 text-xs leading-5">{data.warnings.slice(0, 2).join(" ")}</p> : null}
      <section className="rounded-2xl bg-white p-3">
        <h2 className="text-sm font-semibold">Coming up · 30 days</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {data && data.occasions.length === 0 ? <li className="text-sm text-[#0B2545]/60">Nothing in the next 30 days.</li> : null}
          {data?.occasions.map((item) => (
            <li key={`${item.contactId}-${item.label}-${item.date}`}>
              <button type="button" className="w-full rounded-xl bg-[#F4F0E6] px-3 py-2 text-left" onClick={() => setOpenId(item.contactId)}>
                <span className="block text-sm font-semibold">{item.name}</span>
                <span className="text-xs text-[#0B2545]/70">{item.label} · {item.date} · {item.daysUntil === 0 ? "today" : `${item.daysUntil} days`}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <form
        className="grid gap-2 rounded-2xl bg-white p-3 sm:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const formEl = event.currentTarget;
          const form = new FormData(formEl);
          setCreating(true);
          fetch("/api/contacts", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              last: form.get("last"),
              first: form.get("first"),
              phone: form.get("phone"),
              email: form.get("email"),
              type: form.get("type"),
              source: form.get("source"),
            }),
          })
            .then(async (response) => {
              const payload = (await response.json()) as { id?: string; error?: string };
              if (!response.ok) throw new Error(payload.error || "The contact was not created.");
              if (payload.id) setOpenId(payload.id);
              formEl.reset();
              await load();
            })
            .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "The contact was not created."))
            .finally(() => setCreating(false));
        }}
      >
        <h2 className="text-sm font-semibold sm:col-span-4">New contact</h2>
        <Input name="last" placeholder="Last name" required />
        <Input name="first" placeholder="First name" required />
        <Input name="phone" placeholder="Mobile phone" />
        <Input name="email" placeholder="Email" type="email" />
        <select name="type" className="h-10 rounded-lg border border-[#0B2545]/15 px-2 text-sm" defaultValue="Buyer">
          <option>Buyer</option>
          <option>Seller</option>
        </select>
        <Input name="source" placeholder="Lead source" />
        <Button type="submit" disabled={creating}>{creating ? "Adding…" : "Add contact"}</Button>
      </form>
      <div className="grid gap-2 sm:grid-cols-4">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, phone, email" />
        <Select label="Type" value={type} onChange={setType} options={data?.choices.types ?? []} />
        <Select label="Tier" value={tier} onChange={setTier} options={data?.choices.tiers ?? []} />
        <Select label="Lead status" value={status} onChange={setStatus} options={data?.choices.statuses ?? []} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={overdue} onChange={(event) => setOverdue(event.target.checked)} />
        Follow-up due or overdue
      </label>
      <ul className="flex flex-col gap-2">
        {data?.contacts.map((person) => (
          <li key={person.id}>
            <button type="button" className="w-full rounded-2xl bg-white px-3 py-3 text-left ring-1 ring-[#0B2545]/10" onClick={() => setOpenId(person.id)}>
              <span className="block text-sm font-semibold">{person.name}</span>
              <span className="text-xs text-[#0B2545]/70">
                {[person.tier && `Tier ${person.tier}`, person.leadStatus, person.contactTypes.join(", "), person.phone, person.email].filter(Boolean).join(" · ") || "No details yet"}
                {person.overdue ? ` · follow-up ${person.nextFollowUp}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {data && data.contacts.length === 0 ? <p className="text-sm text-[#0B2545]/60">No one matches.</p> : null}
      {openId ? <ContactPanel id={openId} onClose={() => setOpenId(null)} /> : null}
    </GateFrame>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <select aria-label={label} className="h-10 rounded-lg border border-[#0B2545]/15 bg-white px-2 text-sm" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{label}</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  );
}
