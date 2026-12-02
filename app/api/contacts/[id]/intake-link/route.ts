import { rejectsCrossSite } from "@/lib/auth";
import { intakeLink } from "@/lib/crm";
import { errorResponse, requestOrigin } from "@/lib/http";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (rejectsCrossSite(request)) return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return Response.json({ error: "That contact is not in the book." }, { status: 400 });
  try {
    return Response.json(await intakeLink(id, requestOrigin(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
