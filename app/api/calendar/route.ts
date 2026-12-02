import { loadWeekCalendar } from "@/lib/crm";
import { errorResponse } from "@/lib/http";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function GET() {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  try {
    return Response.json(await loadWeekCalendar());
  } catch (error) {
    return errorResponse(error);
  }
}
