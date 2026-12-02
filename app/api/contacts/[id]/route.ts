import { rejectsCrossSite } from "@/lib/auth";
import { loadContact, saveContact } from "@/lib/crm";
import { errorResponse, readJson } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const { id } = await context.params;
  if (!safeId(id)) return Response.json({ error: "That contact is not in the book." }, { status: 400 });
  try {
    return Response.json(await loadContact(id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (rejectsCrossSite(request)) return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const { id } = await context.params;
  if (!safeId(id)) return Response.json({ error: "That contact is not in the book." }, { status: 400 });
  const body = await readJson(request);
  if (!isRecord(body) || !isRecord(body.changes)) {
    return Response.json({ error: "Send the fields that changed." }, { status: 400 });
  }
  const changes: Record<string, string> = {};
  for (const [key, value] of Object.entries(body.changes)) {
    if (typeof value === "string") changes[key] = value;
  }
  try {
    return Response.json(await saveContact(id, changes));
  } catch (error) {
    return errorResponse(error);
  }
}

function safeId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,80}$/.test(id);
}
