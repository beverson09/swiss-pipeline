"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { formatDate } from "@/lib/dates";
import type { PublicDeal } from "@/lib/portal-view";

export function PortalScreen({ hasLogo }: { hasLogo: boolean }) {
  const params = useParams<{ token: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const [deal, setDeal] = useState<PublicDeal | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/portal/${encodeURIComponent(token)}`)
      .then(async (response) => {
        const payload = (await response.json()) as PublicDeal & { error?: string };
        if (!response.ok) throw new Error(payload.error || "This client link is not active.");
        return payload;
      })
      .then((payload) => {
        if (!cancelled) setDeal(payload);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "This client link is not active.");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="min-h-dvh bg-[#F4F0E6]">
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <LogoSlot hasLogo={hasLogo} />
          <div>
            <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.16em]">SWISS REALTY GROUP</p>
            <p className="text-xs text-[#E6C35C]">Your transaction</p>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        {error ? <p className="rounded-2xl bg-white px-4 py-6 text-sm text-[#C2413B]">{error}</p> : null}
        {!deal && !error ? <p className="text-sm text-[#0B2545]/70">Opening your update…</p> : null}
        {deal ? (
          <>
            <section className="rounded-2xl bg-white p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#C9A227]">Where things stand</p>
              <h1 className="mt-1 text-2xl font-semibold text-[#0B2545]">{deal.name}</h1>
              {deal.property ? <p className="text-sm text-[#0B2545]/70">{deal.property}</p> : null}
              <p className="mt-3 inline-block rounded-full bg-[#0B2545] px-3 py-1 text-sm font-semibold text-white">{deal.stage}</p>
            </section>
            <section className="rounded-2xl bg-white p-4">
              <h2 className="text-sm font-semibold text-[#0B2545]">Next steps</h2>
              {deal.steps.length === 0 ? (
                <p className="mt-2 text-sm text-[#0B2545]/70">Nothing is waiting on the checklist right now.</p>
              ) : (
                <ol className="mt-2 flex flex-col gap-2">
                  {deal.steps.map((step) => (
                    <li key={step.label} className="rounded-xl bg-[#F4F0E6] px-3 py-2 text-sm">
                      <span className="font-semibold">{step.label}</span>
                      {step.due ? <span className="text-[#0B2545]/70"> · {formatDate(step.due)}</span> : null}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <a
              href={deal.questionnaireHref}
              className="rounded-full bg-[#C9A227] px-4 py-3 text-center text-sm font-semibold text-[#0B2545]"
            >
              {deal.questionnairePlaceholder ? "Questionnaire link coming soon" : deal.questionnaireLabel}
            </a>
          </>
        ) : null}
      </div>
    </main>
  );
}
