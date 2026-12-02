import { loadDirectory } from "@/lib/crm";
import { errorResponse } from "@/lib/http";
import { isSessionResponse, requireSession } from "@/lib/session";

export async function GET(request: Request) {
  const session = await requireSession();
  if (isSessionResponse(session)) return session;
  const url = new URL(request.url);
  try {
    return Response.json(
      await loadDirectory({
        q: url.searchParams.get("q") ?? undefined,
        type: url.searchParams.get("type") ?? undefined,
        tier: url.searchParams.get("tier") ?? undefined,
        leadStatus: url.searchParams.get("status") ?? undefined,
        overdue: url.searchParams.get("overdue") === "1",
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
