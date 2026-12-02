import { loadEmailQueue } from "@/lib/crm";
import { errorResponse } from "@/lib/http";
import { isSessionResponse, requireSessionOrEmailBearer } from "@/lib/session";

export async function GET(request: Request) {
  const session = await requireSessionOrEmailBearer(request);
  if (isSessionResponse(session)) return session;
  try {
    return Response.json(await loadEmailQueue());
  } catch (error) {
    return errorResponse(error);
  }
}
