import { rejectsCrossSite } from "@/lib/auth";
import { errorResponse, readJson, requestOrigin } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { createShareLink } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";
import { isPipeline } from "@/lib/types";

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "That link has to be created from this site." }, { status: 403 });
  }
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const body = await readJson(request);
  if (!isRecord(body) || !isPipeline(body.pipeline) || typeof body.pageId !== "string") {
    return Response.json({ error: "Choose a deal to share." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9-]{1,80}$/.test(body.pageId)) {
    return Response.json({ error: "That card could not be shared." }, { status: 400 });
  }
  try {
    return Response.json(await createShareLink(body.pipeline, body.pageId, requestOrigin(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
