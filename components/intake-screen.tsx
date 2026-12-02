"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { Button } from "@/components/ui/button";
import { BUYER_QUESTIONS, SELLER_QUESTIONS, type IntakeKind, type IntakeQuestion } from "@/lib/intake";

export function IntakeScreen({ hasLogo }: { hasLogo: boolean }) {
  const params = useParams<{ token: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const [greeting, setGreeting] = useState("");
  const [kind, setKind] = useState<IntakeKind>("buyer");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(`/api/intake/${encodeURIComponent(token)}`)
      .then(async (response) => {
        const payload = (await response.json()) as { greeting?: string; kind?: IntakeKind; error?: string };
        if (!response.ok) throw new Error(payload.error || "This intake link is not active.");
        return payload;
      })
      .then((payload) => {
        if (cancelled) return;
        setGreeting(payload.greeting || "there");
        if (payload.kind === "seller" || payload.kind === "buyer") setKind(payload.kind);
        setReady(true);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "This intake link is not active.");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const questions = kind === "seller" ? SELLER_QUESTIONS : BUYER_QUESTIONS;

  return (
    <main className="min-h-dvh bg-[#F4F0E6]">
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <LogoSlot hasLogo={hasLogo} />
          <div>
            <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.16em]">SWISS REALTY GROUP</p>
            <p className="text-xs text-[#E6C35C]">A few questions before we dig in</p>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-6">
        {error ? <p className="rounded-2xl bg-white px-4 py-4 text-sm text-[#C2413B]">{error}</p> : null}
        {done ? (
          <section className="rounded-2xl bg-white p-5">
            <h1 className="text-2xl font-semibold">Got it. Thank you.</h1>
            <p className="mt-2 text-sm leading-6 text-[#0B2545]/75">BJ has your answers. He will follow up from here. You can close this page.</p>
          </section>
        ) : null}
        {ready && !done ? (
          <form
            className="flex flex-col gap-3 rounded-2xl bg-white p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const answers: Record<string, string> = {};
              for (const question of questions) {
                answers[question.id] = question.kind === "multi"
                  ? form.getAll(question.id).map((item) => String(item).trim()).filter(Boolean).join(", ")
                  : String(form.get(question.id) ?? "").trim();
              }
              setPending(true);
              setError(undefined);
              fetch(`/api/intake/${encodeURIComponent(token)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ kind, consent: form.get("consent") === "yes", answers }),
              })
                .then(async (response) => {
                  const payload = (await response.json()) as { error?: string; warnings?: string[] };
                  if (!response.ok) throw new Error(payload.error || "The answers were not saved.");
                  setDone(true);
                })
                .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "The answers were not saved."))
                .finally(() => setPending(false));
            }}
          >
            <h1 className="text-2xl font-semibold">Hi {greeting}</h1>
            <p className="text-sm leading-6 text-[#0B2545]/75">This stays between you and BJ. It takes a few minutes. Use the side that matches what you want to do.</p>
            <div className="flex gap-2">
              <Button type="button" variant={kind === "buyer" ? "default" : "outline"} onClick={() => setKind("buyer")}>Buying</Button>
              <Button type="button" variant={kind === "seller" ? "default" : "outline"} onClick={() => setKind("seller")}>Selling</Button>
            </div>
            {questions.map((question) => (
              <QuestionField key={question.id} question={question} />
            ))}
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-1" type="checkbox" name="consent" value="yes" required />
              BJ can save these answers on my contact record.
            </label>
            <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send answers"}</Button>
          </form>
        ) : null}
        {!ready && !error ? <p className="text-sm text-[#0B2545]/70">Opening the questionnaire…</p> : null}
      </div>
    </main>
  );
}

function QuestionField({ question }: { question: IntakeQuestion }) {
  const className = "mt-1 w-full rounded-lg border border-[#0B2545]/15 px-3 py-2 text-sm";
  return (
    <label className="block text-sm">
      <span className="font-semibold">{question.label}{question.required ? "" : " (optional)"}</span>
      {question.kind === "textarea" ? <textarea className={className} name={question.id} rows={3} required={question.required} /> : null}
      {question.kind === "select" ? (
        <select className={className} name={question.id} defaultValue="" required={question.required}>
          <option value="">{question.required ? "Choose one" : "Skip"}</option>
          {question.options?.map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : null}
      {question.kind === "multi" ? (
        <select className={className} name={question.id} multiple required={question.required} size={Math.min(6, question.options?.length ?? 3)}>
          {question.options?.map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : null}
      {question.kind === "text" || question.kind === "number" ? (
        <input className={className} name={question.id} inputMode={question.kind === "number" ? "numeric" : "text"} required={question.required} />
      ) : null}
    </label>
  );
}
