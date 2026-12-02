import { rejectsCrossSite } from "@/lib/auth";
import { addContact } from "@/lib/crm";
import { errorResponse, readJson } from "@/lib/http";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  try {
    return Response.json(await addContact(await readJson(request)), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
