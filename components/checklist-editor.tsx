"use client";

import { checklistLabel, emptyChecklist, normalizeChecklist } from "@/lib/checklist";
import type { ChecklistItem, PipelineId } from "@/lib/types";

export function ChecklistEditor({
  pipeline,
  items,
  persisted,
  saving,
  onChange,
}: {
  pipeline: PipelineId;
  items: ChecklistItem[] | null | undefined;
  persisted: boolean;
  saving: boolean;
  onChange: (items: ChecklistItem[]) => void;
}) {
  const rows = normalizeChecklist(items ?? emptyChecklist());
  return (
    <div className="rounded-2xl bg-white p-3 text-[#0B2545]">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">Contract to close</h3>
        <p className="text-xs text-[#0B2545]/60">{persisted ? "Saved with this deal" : "Kept in server memory"}</p>
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {rows.map((item) => (
          <li key={item.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
            <input
              type="checkbox"
              checked={item.done}
              disabled={saving}
              aria-label={`${checklistLabel(pipeline, item.id)} done`}
              onChange={(event) => onChange(rows.map((row) => (row.id === item.id ? { ...row, done: event.target.checked } : row)))}
            />
            <span className={`text-sm ${item.done ? "text-[#0B2545]/45 line-through" : ""}`}>
              {checklistLabel(pipeline, item.id)}
            </span>
            <input
              type="date"
              value={item.due ?? ""}
              disabled={saving}
              aria-label={`${checklistLabel(pipeline, item.id)} due date`}
              className="h-8 rounded-lg border border-[#0B2545]/15 px-2 text-xs"
              onChange={(event) =>
                onChange(rows.map((row) => (row.id === item.id ? { ...row, due: event.target.value || null } : row)))
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
