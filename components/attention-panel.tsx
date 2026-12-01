"use client";

import type { ViewCard } from "@/lib/types";

export function AttentionPanel({
  cards,
  threshold,
  onOpen,
}: {
  cards: ViewCard[];
  threshold: number;
  onOpen: (id: string) => void;
}) {
  const rows = cards
    .filter((card) => card.needsAttention)
    .sort((a, b) => b.quietDays - a.quietDays || a.name.localeCompare(b.name));
  return (
    <section className="rounded-2xl border border-[#0B2545]/10 bg-white p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#0B2545]">Needs attention</h2>
        <p className="text-xs text-[#0B2545]/60">{threshold}+ days with no edit or contact</p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-[#0B2545]/70">Every open deal has been touched inside {threshold} days.</p>
      ) : (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {rows.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpen(card.id)}
              className="min-w-[148px] shrink-0 rounded-xl border border-[#C2413B]/30 bg-[#FDECEC] px-3 py-2 text-left"
            >
              <span className="block text-sm font-semibold text-[#0B2545]">{card.name}</span>
              <span className="text-xs text-[#C2413B]">{card.quietDays} days</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
