import { rejectsCrossSite } from "@/lib/auth";
import { normalizeChecklist } from "@/lib/checklist";
import { errorResponse, readJson } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { saveChecklist } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";
import { isPipeline, type ChecklistItem, type ChecklistItemId } from "@/lib/types";

const IDS = new Set<ChecklistItemId>(["inspection", "appraisal", "financing", "title", "walkthrough", "closing"]);

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  }
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const body = await readJson(request);
  if (!isRecord(body) || !isPipeline(body.pipeline) || typeof body.pageId !== "string" || !Array.isArray(body.items)) {
    return Response.json({ error: "Choose a deal and a checklist." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9-]{1,80}$/.test(body.pageId)) {
    return Response.json({ error: "That card could not be updated." }, { status: 400 });
  }
  const items: ChecklistItem[] = [];
  for (const item of body.items) {
    if (!isRecord(item) || typeof item.id !== "string" || !IDS.has(item.id as ChecklistItemId)) continue;
    items.push({
      id: item.id as ChecklistItemId,
      due: typeof item.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.due) ? item.due : null,
      done: item.done === true,
    });
  }
  try {
    return Response.json(await saveChecklist(body.pipeline, body.pageId, normalizeChecklist(items)));
  } catch (error) {
    return errorResponse(error);
  }
}
