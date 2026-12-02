import { rejectsCrossSite } from "@/lib/auth";
import { loadIntakeForm, submitIntake } from "@/lib/crm";
import { errorResponse, readJson } from "@/lib/http";
import { allowAttempt, clientIp } from "@/lib/rate-limit";
import type { IntakeKind } from "@/lib/intake";

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  try {
    const form = await loadIntakeForm(token);
    if (!form) return Response.json({ error: "This intake link is not active." }, { status: 404 });
    return Response.json(form);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  if (rejectsCrossSite(request)) return Response.json({ error: "That update has to come from this site." }, { status: 403 });
  const { token } = await context.params;
  if (!allowAttempt(attempts, `${clientIp(request)}:${token}`, Date.now(), 6, 10 * 60 * 1000)) {
    return Response.json({ error: "Too many tries. Wait a few minutes and submit again." }, { status: 429 });
  }
  const body = await readJson(request);
  const kind = body && typeof body === "object" && "kind" in body ? (body as { kind?: unknown }).kind : "";
  if (kind !== "buyer" && kind !== "seller") {
    return Response.json({ error: "Choose the buyer or seller questionnaire." }, { status: 400 });
  }
  try {
    return Response.json(await submitIntake(token, kind as IntakeKind, body));
  } catch (error) {
    return errorResponse(error);
  }
}
