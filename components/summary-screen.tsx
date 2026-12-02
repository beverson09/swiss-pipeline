"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { LoginScreen } from "@/components/login-screen";
import { SectionNav } from "@/components/section-nav";
import { useGate } from "@/components/use-gate";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { WeeklySummary } from "@/lib/summary";

export function SummaryScreen({ hasLogo }: { hasLogo: boolean }) {
  const session = useGate();
  const [data, setData] = useState<WeeklySummary | null>(null);
  const [calendar, setCalendar] = useState<{ events: Array<{ uid: string; title: string; start: string }>; hint: string | null; warning: string | null } | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (session.state !== "ready") return;
    let cancelled = false;
    fetch("/api/calendar", { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as { events?: Array<{ uid: string; title: string; start: string }>; hint?: string | null; warning?: string | null; error?: string };
        if (!response.ok) throw new Error(payload.error || "The calendar could not be loaded.");
        return payload;
      })
      .then((payload) => {
        if (!cancelled) setCalendar({ events: payload.events ?? [], hint: payload.hint ?? null, warning: payload.warning ?? null });
      })
      .catch(() => {
        if (!cancelled) setCalendar({ events: [], hint: null, warning: "The calendar could not be loaded." });
      });
    fetch("/api/summary", { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as WeeklySummary & { error?: string };
        if (!response.ok) throw new Error(payload.error || "The weekly summary could not be loaded.");
        return payload;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "The weekly summary could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (session.state === "booting") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0B2545] text-white">
        <h1 className="text-2xl font-semibold">Waking up the pipeline</h1>
      </main>
    );
  }
  if (session.state === "misconfigured") {
    return <main className="p-6 text-[#0B2545]">{session.message}</main>;
  }
  if (session.state === "login") {
    return (
      <LoginScreen
        hasLogo={hasLogo}
        mode={session.mode}
        hint={session.hint}
        onSubmit={async (password) => {
          await fetch("/api/login", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
          });
          window.location.reload();
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#F4F0E6]">
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] text-white">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <LogoSlot hasLogo={hasLogo} />
            <div>
              <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em]">SWISS REALTY GROUP</p>
              <p className="text-xs tracking-[0.08em] text-[#E6C35C]">THIS WEEK</p>
            </div>
          </div>
          <SectionNav current="summary" />
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4">
        <p className="text-sm text-[#0B2545]/75">
          Stalled deals have had no Notion edit for more than 21 days. Follow-ups are checklist items due within 7 days.
          PM opportunities are referrals that do not have a signed agreement yet. This page does not send email.
        </p>
        {error ? <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]">{error}</p> : null}
        <section className="rounded-2xl bg-white p-3">
          <h2 className="text-sm font-semibold">Calendar · next 14 days</h2>
          {calendar?.hint ? <p className="mt-1 text-sm leading-6 text-[#0B2545]/70">{calendar.hint}</p> : null}
          {calendar?.warning ? <p className="mt-1 text-sm text-[#C2413B]">{calendar.warning}</p> : null}
          {calendar && !calendar.hint && calendar.events.length === 0 ? <p className="mt-1 text-sm text-[#0B2545]/60">Nothing on the calendar in the next 14 days.</p> : null}
          <ul className="mt-2 flex flex-col gap-1">
            {calendar?.events.map((event) => (
              <li key={event.uid} className="text-sm">{event.start.slice(0, 16).replace("T", " ")} · {event.title}</li>
            ))}
          </ul>
        </section>
        {data ? (
          <div className="grid gap-4 lg:grid-cols-3">
            <List title={`Stalled · ${data.stalled.length}`} empty="No deals are past 21 days.">
              {data.stalled.map((deal) => (
                <a key={`${deal.pipeline}-${deal.id}`} href={`/?tab=${deal.pipeline}&deal=${deal.id}`} className="block rounded-xl bg-[#FDECEC] px-3 py-2">
                  <span className="block text-sm font-semibold">{deal.name}</span>
                  <span className="text-xs text-[#C2413B]">{deal.stage} · {deal.days} days</span>
                </a>
              ))}
            </List>
            <List title={`Follow-ups due · ${data.followUps.length}`} empty="No checklist dates fall in the next 7 days.">
              {data.followUps.map((item) => (
                <a key={`${item.id}-${item.item}`} href={`/?tab=${item.pipeline}&deal=${item.id}`} className="block rounded-xl bg-white px-3 py-2 ring-1 ring-[#0B2545]/10">
                  <span className="block text-sm font-semibold">{item.name}</span>
                  <span className={`text-xs ${item.overdue ? "text-[#C2413B]" : "text-[#0B2545]/70"}`}>
                    {item.label} · {formatDate(item.due)}
                    {item.overdue ? " · overdue" : ""}
                  </span>
                </a>
              ))}
            </List>
            <List title={`PM opportunities · ${data.pmOpportunities.length}`} empty="No open referrals are waiting on an introduction.">
              {data.pmOpportunities.map((deal) => (
                <a key={deal.id} href={`/?tab=pm&deal=${deal.id}`} className="block rounded-xl bg-white px-3 py-2 ring-1 ring-[#0B2545]/10">
                  <span className="block text-sm font-semibold">{deal.name}</span>
                  <span className="text-xs text-[#0B2545]/70">
                    {deal.stage}
                    {deal.fee != null ? ` · ${formatMoney(deal.fee, "fee")}` : ""}
                    {deal.units ? ` · ${deal.units} units` : ""}
                  </span>
                </a>
              ))}
            </List>
          </div>
        ) : (
          <p className="rounded-2xl bg-white px-4 py-8 text-sm text-[#0B2545]/70">Loading this week…</p>
        )}
      </main>
    </div>
  );
}

function List({ title, empty, children }: { title: string; empty: string; children: ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  const filled = items.some(Boolean);
  return (
    <section className="rounded-2xl border border-[#0B2545]/10 bg-[#F4F0E6] p-3">
      <h2 className="text-sm font-semibold text-[#0B2545]">{title}</h2>
      <div className="mt-2 flex flex-col gap-2">{filled ? children : <p className="text-sm text-[#0B2545]/65">{empty}</p>}</div>
    </section>
  );
}
