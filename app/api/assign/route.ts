import { rejectsCrossSite } from "@/lib/auth";
import { errorResponse, readJson } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { assignContact } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  }
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const body = await readJson(request);
  if (!isRecord(body) || typeof body.pageId !== "string" || (body.funnelType !== "Buyer" && body.funnelType !== "Seller")) {
    return Response.json({ error: "Choose Buyer or Seller." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9-]{1,80}$/.test(body.pageId)) {
    return Response.json({ error: "That contact could not be updated." }, { status: 400 });
  }
  try {
    await assignContact(body.pageId, body.funnelType);
    return Response.json({ ok: true, funnelType: body.funnelType });
  } catch (error) {
    return errorResponse(error);
  }
}
