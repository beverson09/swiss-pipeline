"use client";

import { FormEvent, useEffect, useState } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { LoginScreen } from "@/components/login-screen";
import { SectionNav } from "@/components/section-nav";
import { Button } from "@/components/ui/button";
import { useGate } from "@/components/use-gate";
import { formatMoney } from "@/lib/money";
import type { GoalMetric, GoalSnapshot, GoalTargets } from "@/lib/goals";

type GoalsPayload = { targets: GoalTargets; month: GoalSnapshot; year: GoalSnapshot };

export function GoalsScreen({ hasLogo }: { hasLogo: boolean }) {
  const session = useGate();
  const [data, setData] = useState<GoalsPayload | null>(null);
  const [error, setError] = useState<string>();
  const [draft, setDraft] = useState<GoalTargets | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session.state !== "ready") return;
    let cancelled = false;
    fetch("/api/goals", { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as GoalsPayload & { error?: string };
        if (!response.ok) throw new Error(payload.error || "Goals could not be loaded.");
        return payload;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setDraft(payload.targets);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Goals could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (session.state === "booting") return <Waking hasLogo={hasLogo} />;
  if (session.state === "misconfigured") return <Notice title="The pipeline is not ready" body={session.message} />;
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

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(undefined);
    try {
      const response = await fetch("/api/goals", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const payload = (await response.json()) as GoalsPayload & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Goals were not saved.");
      setData(payload);
      setDraft(payload.targets);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Goals were not saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F4F0E6]">
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] text-white">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <LogoSlot hasLogo={hasLogo} />
            <div>
              <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em]">SWISS REALTY GROUP</p>
              <p className="text-xs tracking-[0.08em] text-[#E6C35C]">GOALS</p>
            </div>
          </div>
          <SectionNav current="goals" />
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4">
        <p className="text-sm text-[#0B2545]/75">
          Closings and GCI come from closed buyer and seller deals. Referral fees use the Notion fee estimate, or $200
          for 1 unit, $250 each for 2–4, and $300 each for 5 or more. The pace line is the share of the month or year
          that has already passed.
        </p>
        {error ? <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]">{error}</p> : null}
        {data ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <PeriodCard title="This month" snapshot={data.month} />
            <PeriodCard title="This year" snapshot={data.year} />
          </div>
        ) : (
          <p className="rounded-2xl bg-white px-4 py-8 text-sm text-[#0B2545]/70">Loading goals…</p>
        )}
        {draft ? (
          <form onSubmit={save} className="rounded-2xl border border-[#0B2545]/10 bg-white p-4">
            <h2 className="text-sm font-semibold">Targets</h2>
            <p className="mt-1 text-xs text-[#0B2545]/60">
              Environment variables set the starting numbers. A change here lasts until the server restarts.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <NumberField label="Closings this month" value={draft.closingsMonth} onChange={(value) => setDraft({ ...draft, closingsMonth: value })} />
              <NumberField label="Closings this year" value={draft.closingsYear} onChange={(value) => setDraft({ ...draft, closingsYear: value })} />
              <NumberField label="GCI this month" value={draft.gciMonth} onChange={(value) => setDraft({ ...draft, gciMonth: value })} />
              <NumberField label="GCI this year" value={draft.gciYear} onChange={(value) => setDraft({ ...draft, gciYear: value })} />
              <NumberField label="PM fees this month" value={draft.pmFeesMonth} onChange={(value) => setDraft({ ...draft, pmFeesMonth: value })} />
              <NumberField label="PM fees this year" value={draft.pmFeesYear} onChange={(value) => setDraft({ ...draft, pmFeesYear: value })} />
            </div>
            <Button type="submit" variant="gold" className="mt-4" disabled={saving}>
              {saving ? "Saving…" : "Save targets"}
            </Button>
          </form>
        ) : null}
      </main>
    </div>
  );
}

function PeriodCard({ title, snapshot }: { title: string; snapshot: GoalSnapshot }) {
  return (
    <section className="rounded-2xl border border-[#0B2545]/10 bg-white p-4">
      <h2 className="text-lg font-semibold text-[#0B2545]">{title}</h2>
      <div className="mt-3 flex flex-col gap-4">
        <MetricRow label="Closings" metric={snapshot.closings} format={(value) => String(Math.round(value))} />
        <MetricRow label="GCI" metric={snapshot.gci} format={(value) => formatMoney(value, "price")} />
        <MetricRow label="Swiss PMG fees" metric={snapshot.pmFees} format={(value) => formatMoney(value, "fee")} />
      </div>
    </section>
  );
}

function MetricRow({ label, metric, format }: { label: string; metric: GoalMetric; format: (value: number) => string }) {
  const width = metric.target > 0 ? Math.min(100, Math.round((metric.actual / metric.target) * 100)) : 0;
  const pace = metric.target > 0 ? Math.min(100, Math.round((metric.pace / metric.target) * 100)) : 0;
  const tone = metric.status === "behind" ? "text-[#C2413B]" : metric.status === "on-track" ? "text-[#1F7A4D]" : "text-[#0B2545]/60";
  const status = metric.status === "behind" ? "Behind" : metric.status === "on-track" ? "On track" : "No target";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">{label}</p>
        <p className={`text-xs font-semibold ${tone}`}>{status}</p>
      </div>
      <p className="text-xs text-[#0B2545]/65">
        {format(metric.actual)} of {format(metric.target)} · pace {format(metric.pace)}
      </p>
      <div className="relative mt-1 h-2 rounded-full bg-[#F4F0E6]">
        <div className="h-2 rounded-full bg-[#0B2545]" style={{ width: `${width}%` }} />
        <div className="absolute top-[-3px] h-3.5 w-0.5 bg-[#C9A227]" style={{ left: `${pace}%` }} />
      </div>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-[#0B2545]">
      {label}
      <input
        type="number"
        min={0}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-10 rounded-xl border border-[#0B2545]/15 px-3 text-sm"
      />
    </label>
  );
}

function Waking({ hasLogo }: { hasLogo: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#0B2545] px-6 text-center text-white">
      <LogoSlot hasLogo={hasLogo} />
      <h1 className="text-2xl font-semibold">Waking up the pipeline</h1>
    </main>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F4F0E6] px-4">
      <section className="max-w-lg rounded-3xl border-t-4 border-[#C9A227] bg-white p-6">
        <h1 className="text-2xl font-semibold text-[#0B2545]">{title}</h1>
        <p className="mt-2 text-sm text-[#0B2545]/75">{body}</p>
      </section>
    </main>
  );
}
