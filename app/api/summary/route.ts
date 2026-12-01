import { errorResponse } from "@/lib/http";
import { loadWeeklySummary } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function GET() {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  try {
    return Response.json(await loadWeeklySummary());
  } catch (error) {
    return errorResponse(error);
  }
}
