import { rejectsCrossSite } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { loadGoals, saveGoalTargets } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";
import type { GoalTargets } from "@/lib/goals";

export async function GET() {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  try {
    return Response.json(await loadGoals());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  }
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const body = await readJson(request);
  if (!isRecord(body)) return Response.json({ error: "Send the goal numbers." }, { status: 400 });
  const partial: Partial<GoalTargets> = {};
  for (const key of ["closingsMonth", "closingsYear", "gciMonth", "gciYear", "pmFeesMonth", "pmFeesYear"] as const) {
    const value = body[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) partial[key] = value;
  }
  try {
    saveGoalTargets(partial);
    return Response.json(await loadGoals());
  } catch (error) {
    return errorResponse(error);
  }
}
