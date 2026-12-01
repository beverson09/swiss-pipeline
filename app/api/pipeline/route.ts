import { errorResponse } from "@/lib/http";
import { loadPipeline } from "@/lib/pipeline";
import { isSessionResponse, requireSession } from "@/lib/session";
import { isPipeline } from "@/lib/types";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const pipeline = new URL(request.url).searchParams.get("pipeline");
  if (!isPipeline(pipeline)) {
    return Response.json({ error: "Choose buyers, sellers, or PM referrals." }, { status: 400 });
  }
  try {
    return Response.json(await loadPipeline(pipeline));
  } catch (error) {
    return errorResponse(error);
  }
}
