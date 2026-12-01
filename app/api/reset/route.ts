import { rejectsCrossSite } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { resetSampleBoard } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "That reset has to come from this site." }, { status: 403 });
  }
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  try {
    resetSampleBoard();
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
