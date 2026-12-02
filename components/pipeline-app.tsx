"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AttentionPanel } from "@/components/attention-panel";
import { ContactPanel } from "@/components/contact-panel";
import { ChecklistEditor } from "@/components/checklist-editor";
import { FunnelChart } from "@/components/funnel-chart";
import { KanbanBoard } from "@/components/kanban-board";
import { LogoSlot } from "@/components/logo-slot";
import { LoginScreen } from "@/components/login-screen";
import { SectionNav } from "@/components/section-nav";
import { Button } from "@/components/ui/button";
import { emptyChecklist } from "@/lib/checklist";
import type { ChecklistItem } from "@/lib/types";
import { formatClock } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { buildView } from "@/lib/view";
import type { PipelineBundle, PipelineId } from "@/lib/types";

const TABS: Array<{ id: PipelineId; label: string }> = [
  { id: "buyer", label: "Buyers" },
  { id: "seller", label: "Sellers" },
  { id: "pm", label: "PM Referrals" },
];

type Session =
  | { state: "booting" }
  | { state: "misconfigured"; message: string }
  | { state: "login"; mode: "demo" | "live"; hint?: string }
  | { state: "ready"; mode: "demo" | "live" };

export function PipelineApp({ hasLogo }: { hasLogo: boolean }) {
  const [session, setSession] = useState<Session>({ state: "booting" });
  const [loginError, setLoginError] = useState<string>();
  const [loginPending, setLoginPending] = useState(false);
  const [tab, setTab] = useState<PipelineId>("buyer");
  const [bundles, setBundles] = useState<Partial<Record<PipelineId, PipelineBundle>>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [note, setNote] = useState<string>();

  const loadPipeline = useCallback(async (pipeline: PipelineId) => {
    setLoading(true);
    setError(undefined);
    try {
      const bundle = await requestJson<PipelineBundle>(`/api/pipeline?pipeline=${pipeline}`);
      setBundles((current) => ({ ...current, [pipeline]: bundle }));
    } catch (caught) {
      if (isAuthError(caught)) {
        setSession(await loggedOutSession());
        return;
      }
      setError(caught instanceof Error ? caught.message : "The board could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    requestJson<SessionPayload>("/api/session")
      .then((payload) => {
        if (cancelled) return;
        if (payload.state === "misconfigured") {
          setSession({ state: "misconfigured", message: payload.message ?? "The pipeline is not configured." });
          return;
        }
        if (payload.state === "ready" && payload.mode) {
          const params = new URLSearchParams(window.location.search);
          const requested = params.get("tab");
          if (requested === "buyer" || requested === "seller" || requested === "pm") setTab(requested);
          const deal = params.get("deal");
          if (deal) {
            setSelectedId(deal);
            setRecordId(deal);
          }
          setLoading(true);
          setSession({ state: "ready", mode: payload.mode });
          return;
        }
        setSession({ state: "login", mode: payload.mode ?? "demo", hint: payload.hint });
      })
      .catch(() => {
        if (!cancelled) {
          setSession({
            state: "misconfigured",
            message: "The app did not answer. If this host was asleep, wait a moment and reload.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (session.state !== "ready") return;
    if (bundles[tab]) return;
    const handle = window.setTimeout(() => {
      void loadPipeline(tab);
    }, 0);
    return () => window.clearTimeout(handle);
  }, [session, tab, bundles, loadPipeline]);

  const bundle = bundles[tab];
  const view = useMemo(() => (bundle ? buildView(bundle) : null), [bundle]);
  const selected = view?.cards.find((card) => card.id === selectedId) ?? null;
  const selectedDeal = bundle?.deals.find((deal) => deal.id === selectedId) ?? null;
  const overdueCount = view?.cards.reduce((sum, card) => sum + card.checklistOverdue, 0) ?? 0;

  const openDeal = useCallback((id: string) => {
    setSelectedId(id);
    window.setTimeout(() => {
      document.getElementById(`deal-${id}`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }, 0);
  }, []);

  const assign = useCallback(
    async (pageId: string, funnelType: "Buyer" | "Seller") => {
      setSaving(true);
      setError(undefined);
      try {
        await requestJson("/api/assign", {
          method: "POST",
          body: JSON.stringify({ pageId, funnelType }),
        });
        setBundles({});
        if (funnelType === "Seller") setTab("seller");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The contact was not sorted.");
      } finally {
        setSaving(false);
      }
    },
    [],
  );

  const saveChecklist = useCallback(
    async (items: ChecklistItem[]) => {
      if (!selectedId || saving) return;
      setSaving(true);
      setNote(undefined);
      try {
        const result = await requestJson<{ checklist: ChecklistItem[]; persisted: boolean; warning?: string }>("/api/checklist", {
          method: "POST",
          body: JSON.stringify({ pipeline: tab, pageId: selectedId, items }),
        });
        setBundles((current) => {
          const existing = current[tab];
          if (!existing) return current;
          return {
            ...current,
            [tab]: {
              ...existing,
              deals: existing.deals.map((deal) => (deal.id === selectedId ? { ...deal, checklist: result.checklist } : deal)),
            },
          };
        });
        if (result.warning) setNote(result.warning);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The checklist was not saved.");
      } finally {
        setSaving(false);
      }
    },
    [saving, selectedId, tab],
  );

  const move = useCallback(
    async (pageId: string, stage: string) => {
      const current = bundles[tab];
      if (!current || saving) return;
      const card = current.deals.find((deal) => deal.id === pageId);
      if (!card || card.stage === stage) {
        setSelectedId(null);
        return;
      }
      const previous = current;
      setBundles((existing) => ({
        ...existing,
        [tab]: {
          ...current,
          deals: current.deals.map((deal) =>
            deal.id === pageId ? { ...deal, stage, editedAt: new Date().toISOString() } : deal,
          ),
        },
      }));
      setSaving(true);
      setError(undefined);
      try {
        const next = await requestJson<PipelineBundle>("/api/move", {
          method: "POST",
          body: JSON.stringify({ pipeline: tab, pageId, stage }),
        });
        setBundles((existing) => ({ ...existing, [tab]: next }));
        setSelectedId(null);
      } catch (caught) {
        setBundles((existing) => ({ ...existing, [tab]: previous }));
        if (isAuthError(caught)) {
          setSession(await loggedOutSession());
          return;
        }
        setError(caught instanceof Error ? caught.message : "The stage was not saved.");
      } finally {
        setSaving(false);
      }
    },
    [bundles, saving, tab],
  );

  const firstPaint = session.state === "ready" && !view && loading && Object.keys(bundles).length === 0 && !error;
  if (session.state === "booting" || firstPaint) {
    return <WakingScreen hasLogo={hasLogo} />;
  }
  if (session.state === "misconfigured") {
    return <ConfigScreen message={session.message} />;
  }
  if (session.state === "login") {
    return (
      <LoginScreen
        hasLogo={hasLogo}
        mode={session.mode}
        hint={session.hint}
        error={loginError}
        pending={loginPending}
        onSubmit={async (password) => {
          setLoginPending(true);
          setLoginError(undefined);
          try {
            const result = await requestJson<{ mode: "demo" | "live" }>("/api/login", {
              method: "POST",
              body: JSON.stringify({ password }),
            });
            setBundles({});
            setSession({ state: "ready", mode: result.mode });
          } catch (caught) {
            setLoginError(caught instanceof Error ? caught.message : "Sign-in failed.");
          } finally {
            setLoginPending(false);
          }
        }}
      />
    );
  }

  return (
    <div className={`min-h-dvh bg-[#F4F0E6] ${selected ? (tab === "pm" ? "pb-40" : "pb-[34rem]") : ""}`}>
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] text-white">
        <div className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <LogoSlot hasLogo={hasLogo} />
            <div>
              <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em] sm:text-base">
                SWISS REALTY GROUP
              </p>
              <p className="text-xs tracking-[0.08em] text-[#E6C35C]">
                {session.mode === "demo" ? "PIPELINE · SAMPLE DATA" : "PIPELINE · NOTION"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((item) => {
              const loaded = bundles[item.id];
              const count = loaded ? buildView(loaded).cards.length : null;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (!bundles[item.id]) setLoading(true);
                    setTab(item.id);
                    setSelectedId(null);
                    setError(undefined);
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                    active ? "bg-[#C9A227] text-[#0B2545]" : "border border-white/30 text-white"
                  }`}
                >
                  {item.label}
                  {count !== null ? ` · ${count}` : ""}
                </button>
              );
            })}
            <SectionNav current="pipeline" />
            {view && tab !== "pm" && overdueCount > 0 ? (
              <span className="rounded-full bg-[#C2413B] px-2 py-1 text-xs font-semibold">Overdue {overdueCount}</span>
            ) : null}
            <Button
              type="button"
              variant="header"
              size="sm"
              onClick={async () => {
                await requestJson("/api/logout", { method: "POST" });
                setBundles({});
                setSelectedId(null);
                setSession({ state: "login", mode: session.mode });
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-4">
        {session.mode === "demo" ? (
          <p className="rounded-xl border border-[#C9A227]/50 bg-[#FFF8E8] px-3 py-2 text-sm text-[#0B2545]">
            Sample data. Names such as Maria Alvarez are examples, never real clients. Dragging a card changes it only
            in this server&apos;s memory.
          </p>
        ) : (
          <p className="rounded-xl border border-[#0B2545]/10 bg-white px-3 py-2 text-sm text-[#0B2545]/80">
            Connected to Notion. Dragging a card writes the new stage back to {view?.stageProperty ?? "the stage field"}.
          </p>
        )}

        {error ? (
          <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]" role="alert">
            {error}
          </p>
        ) : null}

        {view ? (
          <>
            <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat
                label={view.valueKind === "fee" ? "Open fees" : "Open pipeline"}
                value={formatMoney(view.stats.openValue, view.valueKind)}
              />
              <Stat label="Active" value={String(view.stats.openCount)} />
              <Stat label="Lead to close" value={view.stats.leadToClosePct === null ? "—" : `${view.stats.leadToClosePct}%`} />
              <Stat label="Stalled over 21 days" value={String(view.stats.stalled)} tone={view.stats.stalled > 0 ? "alert" : "plain"} />
            </section>
            {view.stats.gci !== null ? (
              <p className="text-sm text-[#0B2545]/70">
                Est. GCI on open deals <span className="font-semibold text-[#0B2545]">{formatMoney(view.stats.gci, "price")}</span>
              </p>
            ) : null}
            {note ? <p className="rounded-xl bg-[#FFF8E8] px-3 py-2 text-sm text-[#0B2545]">{note}</p> : null}
            <AttentionPanel cards={[...view.cards, ...view.unsorted]} threshold={view.attentionDays ?? 14} onOpen={openDeal} />
            {tab === "buyer" && view.unsorted.length > 0 ? (
              <section className="rounded-2xl border border-dashed border-[#C9A227] bg-white p-3">
                <h2 className="text-sm font-semibold text-[#0B2545]">Unsorted contacts</h2>
                <p className="mt-1 text-xs text-[#0B2545]/65">
                  These contacts have no Funnel Type. Choosing Buyer or Seller writes that type and the first stage.
                </p>
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {view.unsorted.map((card) => (
                    <div key={card.id} className="min-w-[180px] shrink-0 rounded-xl bg-[#F4F0E6] p-3">
                      <p className="text-sm font-semibold">{card.name}</p>
                      <p className="text-xs text-[#0B2545]/60">
                        {card.suggestedType ? `Likely ${card.suggestedType.toLowerCase()}. Nothing is written until you choose.` : "No type yet."}
                      </p>
                      {card.phone ? <p className="text-xs text-[#0B2545]/70">{card.phone}</p> : null}
                      <div className="mt-2 flex gap-2">
                        <Button type="button" size="sm" variant="gold" disabled={saving} onClick={() => void assign(card.id, "Buyer")}>
                          Buyer
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => void assign(card.id, "Seller")}>
                          Seller
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {view.warnings.map((warning) => (
              <p key={warning} className="rounded-xl bg-white px-3 py-2 text-sm text-[#0B2545]/75">
                {warning}
              </p>
            ))}
            <FunnelChart phases={view.phases} valueKind={view.valueKind} />
            <KanbanBoard
              phases={view.phases}
              cards={view.cards}
              valueKind={view.valueKind}
              selectedId={selectedId}
              saving={saving}
              blankLabel={view.blankStageLabel ?? "No stage yet"}
              onSelect={(id) => {
                setSelectedId(id);
                setRecordId(id);
              }}
              onMove={(id, stage) => void move(id, stage)}
            />
            <div className="flex flex-col gap-3 text-xs text-[#0B2545]/60 sm:flex-row sm:items-center sm:justify-between">
              <p>
                Green is 7 days or under since the last Notion edit. Gold is past 7. Red is past 21. Closed, lost, and
                fee-paid cards stay quiet. Updated {formatClock(view.fetchedAt) || "just now"} ET.
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void loadPipeline(tab)} disabled={loading || saving}>
                  {loading ? "Refreshing…" : "Refresh"}
                </Button>
                {session.mode === "demo" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await requestJson("/api/reset", { method: "POST" });
                      setSelectedId(null);
                      setBundles({});
                    }}
                  >
                    Reset sample board
                  </Button>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-2xl bg-white px-4 py-10 text-sm text-[#0B2545]/70">
            {loading ? "Loading this pipeline…" : "This pipeline has no cards yet."}
            {!loading && error ? (
              <div className="mt-3">
                <Button type="button" onClick={() => void loadPipeline(tab)}>
                  Try again
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </main>

      {selected && view ? (
        <div className="fixed inset-x-0 bottom-0 z-50 max-h-[40vh] overflow-y-auto border-t-4 border-[#C9A227] bg-[#0B2545] px-4 py-3 text-white">
          {tab !== "pm" && selectedDeal ? (
            <div className="mx-auto mb-3 max-w-[1400px]">
              <ChecklistEditor
                pipeline={tab}
                items={selectedDeal.checklist ?? emptyChecklist()}
                persisted={bundle?.checklistPersisted !== false}
                saving={saving}
                onChange={(items) => void saveChecklist(items)}
              />
            </div>
          ) : null}
          <form
            className="mx-auto flex max-w-[1400px] flex-col gap-3 md:flex-row md:items-center md:justify-between"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const stage = String(data.get("stage") ?? "");
              if (stage) void move(selected.id, stage);
            }}
          >
            <div>
              <p className="font-semibold">{selected.name}</p>
              <p className="text-sm text-white/70">
                {selected.stage || "No stage"} · tap a column, or choose a stage.{" "}
                {saving ? "Saving…" : `This updates ${view.stageProperty}.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="move-stage">
                Move to stage
              </label>
              <select
                id="move-stage"
                name="stage"
                defaultValue={selected.stage}
                key={selected.id + selected.stage}
                className="h-9 max-w-full rounded-lg bg-white px-2 text-sm text-[#0B2545]"
              >
                {view.phases.flatMap((phase) =>
                  phase.stages
                    .filter((stage) => stage.name !== "No stage yet")
                    .map((stage) => (
                      <option key={stage.name} value={stage.name}>
                        {phase.name}: {stage.name}
                      </option>
                    )),
                )}
              </select>
              <Button type="submit" variant="gold" size="sm" disabled={saving}>
                Move
              </Button>
              {tab !== "pm" ? (
                <Button
                  type="button"
                  variant="header"
                  size="sm"
                  onClick={async () => {
                    try {
                      const result = await requestJson<{ url: string; warning?: string }>("/api/portal", {
                        method: "POST",
                        body: JSON.stringify({ pipeline: tab, pageId: selected.id }),
                      });
                      if (result.warning) setNote(result.warning);
                      try {
                        await navigator.clipboard.writeText(result.url);
                        setNote(result.warning ? `${result.warning} Link copied.` : "Client link copied.");
                      } catch {
                        setNote(result.url);
                      }
                    } catch (caught) {
                      setError(caught instanceof Error ? caught.message : "The client link was not created.");
                    }
                  }}
                >
                  Client link
                </Button>
              ) : null}
              {selected.notionUrl ? (
                <a
                  className="rounded-full border border-white/30 px-3 py-1.5 text-xs font-semibold"
                  href={selected.notionUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Notion
                </a>
              ) : null}
              <Button type="button" variant="header" size="sm" onClick={() => { setSelectedId(null); setRecordId(null); }}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}
      {recordId ? <ContactPanel id={recordId} onClose={() => setRecordId(null)} /> : null}
    </div>
  );
}

function Stat({ label, value, tone = "plain" }: { label: string; value: string; tone?: "plain" | "alert" }) {
  return (
    <div className="rounded-2xl border border-[#0B2545]/10 bg-white px-3 py-3">
      <p className="text-xs text-[#0B2545]/60">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone === "alert" ? "text-[#C2413B]" : "text-[#0B2545]"}`}>{value}</p>
    </div>
  );
}

function WakingScreen({ hasLogo }: { hasLogo: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-[#0B2545] px-6 text-center text-white">
      <LogoSlot hasLogo={hasLogo} />
      <div>
        <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em]">SWISS REALTY GROUP</p>
        <h1 className="mt-2 text-3xl font-semibold">Waking up the pipeline</h1>
      </div>
      <p className="max-w-md text-sm leading-6 text-white/75">
        This app runs on a free host that sleeps when nobody is using it. The first visit can take up to a minute, then
        the buyer, seller, and referral boards open.
      </p>
      <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-[#C9A227]" />
      </div>
    </main>
  );
}

function ConfigScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F4F0E6] px-4">
      <section className="max-w-lg rounded-3xl border-t-4 border-[#C9A227] bg-white p-6 shadow-xl">
        <p className="text-xs font-semibold tracking-[0.16em] text-[#C9A227]">SWISS REALTY GROUP</p>
        <h1 className="mt-2 text-2xl font-semibold text-[#0B2545]">The pipeline is not ready</h1>
        <p className="mt-2 text-sm leading-6 text-[#0B2545]/75">{message}</p>
      </section>
    </main>
  );
}

type SessionPayload = {
  state?: "ready" | "login" | "misconfigured";
  mode?: "demo" | "live";
  hint?: string;
  message?: string;
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "same-origin",
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (response.status === 401) {
    const error = new Error(payload.error || "Sign in required.");
    error.name = "AuthError";
    throw error;
  }
  if (!response.ok) {
    throw new Error(payload.error || "The request failed.");
  }
  return payload as T;
}

function isAuthError(error: unknown): boolean {
  return error instanceof Error && error.name === "AuthError";
}

async function loggedOutSession(): Promise<Extract<Session, { state: "login" }>> {
  try {
    const payload = await requestJson<SessionPayload>("/api/session");
    return { state: "login", mode: payload.mode ?? "demo", hint: payload.hint };
  } catch {
    return { state: "login", mode: "demo" };
  }
}
