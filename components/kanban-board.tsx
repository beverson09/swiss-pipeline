"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { ValueKind, ViewCard, ViewPhase } from "@/lib/types";

type Drag = {
  id: string;
  x: number;
  y: number;
  active: boolean;
  over: string | null;
};

export function KanbanBoard({
  phases,
  cards,
  valueKind,
  selectedId,
  saving,
  blankLabel = "No stage yet",
  onSelect,
  onMove,
}: {
  phases: ViewPhase[];
  cards: ViewCard[];
  valueKind: ValueKind;
  selectedId: string | null;
  saving: boolean;
  blankLabel?: string;
  onSelect: (id: string) => void;
  onMove: (id: string, stage: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<({ originX: number; originY: number } & Drag) | null>(null);
  const suppressClicksUntil = useRef(0);
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    function onPointerMove(event: globalThis.PointerEvent) {
      const current = dragRef.current;
      if (!current) return;
      const distance = Math.hypot(event.clientX - current.originX, event.clientY - current.originY);
      const active = current.active || distance > 8;
      let over: string | null = null;
      if (active) {
        const chip = document.getElementById("drag-chip");
        if (chip) chip.style.visibility = "hidden";
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        if (chip) chip.style.visibility = "";
        over = hit?.closest("[data-stage-name]")?.getAttribute("data-stage-name") ?? null;
        if (over === blankLabel && blankLabel !== "Unassigned") over = null;
        const scroller = scrollerRef.current;
        if (scroller) {
          const rect = scroller.getBoundingClientRect();
          if (event.clientX > rect.right - 56) scroller.scrollLeft += 18;
          if (event.clientX < rect.left + 56) scroller.scrollLeft -= 18;
        }
      }
      const next = { id: current.id, x: event.clientX, y: event.clientY, active, over };
      dragRef.current = { ...next, originX: current.originX, originY: current.originY };
      setDrag(next);
    }

    function onPointerUp() {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (current?.active) {
        suppressClicksUntil.current = performance.now() + 400;
        if (current.over) onMove(current.id, current.over);
      }
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [blankLabel, onMove]);

  const draggingCard = drag?.active ? cards.find((card) => card.id === drag.id) : null;

  return (
    <div className="relative">
      <p className="mb-2 text-xs text-[#0B2545]/60">Swipe sideways for every stage. On a phone, tap a card, then tap the stage column.</p>
      <div ref={scrollerRef} className="flex items-start gap-4 overflow-x-auto pb-3">
        {phases.map((phase) => (
          <section key={phase.id} className="flex shrink-0 flex-col gap-2" aria-label={phase.name}>
            <header className="rounded-xl border-b-4 border-[#C9A227] bg-[#0B2545] px-3 py-2 text-white">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">{phase.name}</h3>
                <span className="min-w-6 rounded-full bg-[#C9A227] px-2 text-center text-xs font-bold text-[#0B2545]">
                  {phase.count}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#E6C35C]">
                {formatMoney(phase.value, valueKind)}
                {phase.gci > 0 ? ` · GCI ${formatMoney(phase.gci, "price")}` : ""}
              </p>
            </header>
            <div className="flex items-start gap-2">
              {phase.stages.map((stage) => {
                const columnCards = cards.filter(
                  (card) => card.phaseId === phase.id && (card.stage || blankLabel) === stage.name,
                );
                const armed = Boolean(selectedId) && (stage.name !== "No stage yet");
                const hot = drag?.over === stage.name;
                return (
                  <div
                    key={stage.name}
                    data-stage-name={stage.name}
                    onClick={(event) => {
                      if (performance.now() < suppressClicksUntil.current) return;
                      if ((event.target as HTMLElement).closest("[data-card]")) return;
                      if (!selectedId || stage.name === "No stage yet" || saving) return;
                      onMove(selectedId, stage.name);
                    }}
                    className={cn(
                      "flex w-[232px] min-h-[180px] flex-col gap-2 rounded-xl bg-[#E7E1D4] p-2",
                      armed && "cursor-pointer",
                      hot && "outline outline-2 outline-[#C9A227]",
                    )}
                  >
                    <div className="px-1">
                      <p className="text-xs font-semibold leading-snug text-[#0B2545]">{stage.name}</p>
                      <p className="text-[11px] text-[#0B2545]/55">
                        {stage.count} {stage.count === 1 ? "deal" : "deals"}
                        {stage.value > 0 ? ` · ${formatMoney(stage.value, valueKind)}` : ""}
                      </p>
                    </div>
                    {columnCards.map((card) => (
                      <DealCard
                        key={card.id}
                        card={card}
                        valueKind={valueKind}
                        selected={selectedId === card.id}
                        dimmed={drag?.id === card.id && drag.active}
                        onSelect={() => {
                          if (performance.now() < suppressClicksUntil.current) return;
                          onSelect(card.id);
                        }}
                        onPointerDown={(event) => {
                          if (event.pointerType === "touch" || event.button !== 0 || saving) return;
                          dragRef.current = {
                            id: card.id,
                            originX: event.clientX,
                            originY: event.clientY,
                            x: event.clientX,
                            y: event.clientY,
                            active: false,
                            over: null,
                          };
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {draggingCard && drag ? (
        <div
          id="drag-chip"
          className="pointer-events-none fixed z-40 w-[220px] rounded-xl border border-[#C9A227] bg-white px-3 py-2 text-sm font-semibold text-[#0B2545] shadow-xl"
          style={{ left: drag.x + 12, top: drag.y + 12 }}
        >
          {draggingCard.name}
        </div>
      ) : null}
    </div>
  );
}

function DealCard({
  card,
  valueKind,
  selected,
  dimmed,
  onSelect,
  onPointerDown,
}: {
  card: ViewCard;
  valueKind: ValueKind;
  selected: boolean;
  dimmed: boolean;
  onSelect: () => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  const accent =
    card.aging === "red" ? "#C2413B" : card.aging === "amber" ? "#C9A227" : card.aging === "fresh" ? "#1F7A4D" : "#8DA9C4";
  return (
    <button
      type="button"
      id={`deal-${card.id}`}
      data-card
      onClick={onSelect}
      onPointerDown={onPointerDown}
      aria-pressed={selected}
      className={cn(
        "w-full rounded-xl border border-[#0B2545]/10 border-l-4 bg-white p-2.5 text-left shadow-sm select-none [@media(pointer:fine)]:cursor-grab",
        card.aging === "red" && "bg-[#FDECEC]",
        card.aging === "amber" && "bg-[#FFF8E8]",
        selected && "ring-2 ring-[#C9A227]",
        dimmed && "opacity-40",
      )}
      style={{ borderLeftColor: accent }}
    >
      <span className="block text-sm font-semibold text-[#0B2545]">{card.name}</span>
      {card.detail ? <span className="mt-0.5 block text-xs leading-snug text-[#0B2545]/70">{card.detail}</span> : null}
      <span className="mt-2 flex flex-wrap items-center gap-1.5">
        {card.value !== null ? (
          <span className="text-xs font-semibold text-[#0B2545]">{formatMoney(card.value, valueKind)}</span>
        ) : null}
        {card.tier ? (
          <span className="rounded-md bg-[#0B2545]/5 px-1.5 text-[11px] text-[#0B2545]/80">{card.tier}</span>
        ) : null}
        {card.phone ? <span className="text-[11px] text-[#0B2545]/70">{card.phone}</span> : null}
        {card.stage ? (
          <span className="rounded-md border border-[#0B2545]/10 px-1.5 text-[11px] text-[#0B2545]/80">{card.stage}</span>
        ) : (
          <span className="rounded-md border border-[#C9A227]/50 px-1.5 text-[11px] text-[#0B2545]">Unassigned</span>
        )}
        {card.dual ? (
          <span className="rounded-md bg-[#0B2545] px-1.5 text-[11px] text-[#E6C35C]">Dual</span>
        ) : null}
        {card.probability !== null ? (
          <span className="text-[11px] text-[#0B2545]/60">{card.probability}% likely</span>
        ) : null}
      </span>
      <span className="mt-1.5 block text-[11px] leading-snug text-[#0B2545]/60">
        {card.contactLabel ? `Contact ${card.contactLabel} · ${card.quietDays}d` : `${card.days}d since last edit`}
        {card.aging === "amber" ? " · aging" : ""}
        {card.aging === "red" ? " · stalled" : ""}
        {card.followUpLabel ? ` · Follow up ${card.followUpLabel}` : ""}
        {card.nextStep ? ` · Next: ${card.nextStep}` : ""}
      </span>
      {card.gci != null ? (
        <span className="mt-1 block text-[11px] text-[#0B2545]/70">Est. GCI {formatMoney(card.gci, "price")}</span>
      ) : null}
      {card.nextChecklist ? (
        <span className={`mt-1 block text-[11px] font-semibold ${card.nextChecklist.overdue ? "text-[#C2413B]" : "text-[#0B2545]/75"}`}>
          Next due: {card.nextChecklist.label}
          {card.nextChecklist.dueLabel ? ` · ${card.nextChecklist.dueLabel}` : ""}
          {card.nextChecklist.overdue ? " · overdue" : ""}
        </span>
      ) : null}
      {card.closingLabel || card.listLabel ? (
        <span className="mt-1 block text-[11px] text-[#0B2545]/55">
          {card.closingLabel ? `Close ${card.closingLabel}` : ""}
          {card.closingLabel && card.listLabel ? " · " : ""}
          {card.listLabel ? `Listed ${card.listLabel}` : ""}
        </span>
      ) : null}
    </button>
  );
}
