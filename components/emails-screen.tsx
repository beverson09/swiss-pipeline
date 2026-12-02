"use client";

import { useEffect, useState } from "react";
import { GateFrame } from "@/components/gate-frame";
import { Button } from "@/components/ui/button";
import type { EmailDraft } from "@/lib/email-queue";

export function EmailsScreen({ hasLogo }: { hasLogo: boolean }) {
  const [drafts, setDrafts] = useState<EmailDraft[] | null>(null);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/email-queue", { credentials: "same-origin" })
      .then(async (response) => {
        const payload = (await response.json()) as { drafts?: EmailDraft[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "The drafts could not be loaded.");
        return payload.drafts ?? [];
      })
      .then((next) => {
        if (!cancelled) setDrafts(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "The drafts could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <GateFrame hasLogo={hasLogo} kicker="EMAIL DRAFTS" current="emails">
      <p className="text-sm text-[#0B2545]/75">
        Suggested notes for birthdays, anniversaries, slipped follow-ups, closed clients, and new leads. Nothing here sends mail. Copy a draft or open it in Gmail and send it yourself. People marked Do Not Email, and people with no email, are left off.
      </p>
      {error ? <p className="rounded-xl bg-[#FDECEC] px-3 py-2 text-sm text-[#C2413B]">{error}</p> : null}
      {note ? <p className="rounded-xl bg-white px-3 py-2 text-sm">{note}</p> : null}
      {drafts && drafts.length === 0 ? <p className="rounded-2xl bg-white px-4 py-6 text-sm text-[#0B2545]/70">No drafts right now.</p> : null}
      {!drafts && !error ? <p className="text-sm text-[#0B2545]/70">Gathering drafts…</p> : null}
      <ul className="flex flex-col gap-3">
        {drafts?.map((draft) => (
          <li key={draft.id} className="rounded-2xl bg-white p-4">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#C9A227]">{draft.label.toUpperCase()}</p>
            <h2 className="text-lg font-semibold">{draft.name}</h2>
            <p className="text-xs text-[#0B2545]/60">To {draft.to}</p>
            <p className="mt-2 text-sm font-semibold">{draft.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-[#0B2545]/85">{draft.body}</pre>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(`To: ${draft.to}\nSubject: ${draft.subject}\n\n${draft.body}`).then(
                    () => setNote(`Copied the note for ${draft.name}.`),
                    () => setNote(draft.body),
                  );
                }}
              >
                Copy
              </Button>
              <a className="inline-flex h-8 items-center rounded-full bg-[#0B2545] px-3 text-xs font-semibold text-white" href={draft.gmailUrl} target="_blank" rel="noreferrer">
                Open in Gmail
              </a>
            </div>
          </li>
        ))}
      </ul>
    </GateFrame>
  );
}
