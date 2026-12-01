import { formatMoney } from "@/lib/money";
import type { ValueKind, ViewPhase } from "@/lib/types";

const RAMP = ["#0B2545", "#13315C", "#1D4E89", "#3D6FA8", "#5B8BC4", "#8DA9C4", "#C9A227"];

export function FunnelChart({ phases, valueKind }: { phases: ViewPhase[]; valueKind: ValueKind }) {
  const flow = phases.filter((phase) => phase.kind === "flow");
  const aside = phases.filter((phase) => phase.kind !== "flow" && phase.count > 0);
  if (flow.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[#0B2545]/20 bg-white px-4 py-6 text-sm text-[#0B2545]/70">
        Stages will appear here once Notion returns them.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="md:hidden">
        <MobileFunnel flow={flow} valueKind={valueKind} />
      </div>
      <div className="hidden md:block">
        <DesktopFunnel flow={flow} valueKind={valueKind} />
      </div>
      {aside.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {aside.map((phase) => (
            <span
              key={phase.id}
              className="rounded-full border border-[#0B2545]/10 bg-white px-3 py-1 text-xs text-[#0B2545]/70"
            >
              {phase.name} · {phase.count}
              {phase.value > 0 ? ` · ${formatMoney(phase.value, valueKind)}` : ""}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MobileFunnel({ flow, valueKind }: { flow: ViewPhase[]; valueKind: ValueKind }) {
  return (
    <div className="flex flex-col gap-2">
      {flow.map((phase, index) => {
        const width = 100 - (index * 42) / Math.max(flow.length - 1, 1);
        const fill = index === flow.length - 1 ? "#C9A227" : RAMP[Math.min(index, RAMP.length - 2)];
        const ink = index === flow.length - 1 ? "#0B2545" : "#FFFFFF";
        return (
          <div key={phase.id} style={{ width: `${width}%` }}>
            <div className="rounded-xl px-3 py-2" style={{ background: fill, color: ink }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold">{phase.name}</span>
                <span className="text-lg font-semibold">{phase.count}</span>
              </div>
              <p className="text-xs opacity-80">
                {formatMoney(phase.value, valueKind)}
                {phase.conversionToNext !== null ? ` · ${phase.conversionToNext}% move on` : ""}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DesktopFunnel({ flow, valueKind }: { flow: ViewPhase[]; valueKind: ValueKind }) {
  const width = 1200;
  const segment = width / flow.length;
  const center = 78;
  const maxHeight = 120;
  const minHeight = 42;
  const reached = flow.map((phase) => phase.reached ?? phase.count);
  const top = Math.max(1, reached[0] ?? 1);
  const heightAt = (index: number) => minHeight + (maxHeight - minHeight) * ((reached[Math.min(index, flow.length - 1)] ?? 0) / top);

  return (
    <svg viewBox={`0 0 ${width} 210`} role="img" aria-label="Funnel of deals by phase" className="w-full">
      {flow.map((phase, index) => {
        const x0 = index * segment + 4;
        const x1 = (index + 1) * segment - 4;
        const left = heightAt(index);
        const right = index < flow.length - 1 ? heightAt(index + 1) : left * 0.9;
        const fill = index === flow.length - 1 ? "#C9A227" : RAMP[Math.min(index, RAMP.length - 2)];
        const ink = index === flow.length - 1 ? "#0B2545" : "#FFFFFF";
        const points = [
          `${x0},${center - left / 2}`,
          `${x1},${center - right / 2}`,
          `${x1},${center + right / 2}`,
          `${x0},${center + left / 2}`,
        ].join(" ");
        const label =
          phase.conversionToNext === null
            ? `${phase.reached ?? phase.count} reached`
            : `${phase.conversionToNext}% move on`;
        return (
          <g key={phase.id}>
            <polygon points={points} fill={fill} />
            <text x={(x0 + x1) / 2} y={center + 8} textAnchor="middle" fontSize="28" fontWeight="600" fill={ink}>
              {phase.count}
            </text>
            <text x={(x0 + x1) / 2} y="168" textAnchor="middle" fontSize="15" fontWeight="600" fill="#0B2545">
              {phase.name}
            </text>
            <text x={(x0 + x1) / 2} y="190" textAnchor="middle" fontSize="13" fill="#0B2545" opacity="0.62">
              {formatMoney(phase.value, valueKind)} · {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
