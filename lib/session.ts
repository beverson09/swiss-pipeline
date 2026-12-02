import { cookies } from "next/headers";
import { SESSION_COOKIE, passwordsMatch, verifySession } from "./auth";
import { getConfig } from "./config";

export async function requireSession(): Promise<{ mode: "demo" | "live" } | Response> {
  const config = getConfig();
  if (config.kind === "misconfigured") {
    return Response.json({ error: config.message }, { status: 503 });
  }
  const jar = await cookies();
  if (!verifySession(jar.get(SESSION_COOKIE)?.value, config.password)) {
    return Response.json({ error: "Sign in required." }, { status: 401 });
  }
  return { mode: config.kind };
}

export function isSessionResponse(value: { mode: "demo" | "live" } | Response): value is Response {
  return value instanceof Response;
}

export async function requireSessionOrEmailBearer(request: Request): Promise<{ mode: "demo" | "live" } | Response> {
  if (emailBearerMatches(request)) {
    const config = getConfig();
    if (config.kind === "misconfigured") {
      return Response.json({ error: config.message }, { status: 503 });
    }
    return { mode: config.kind === "live" ? "live" : "demo" };
  }
  return requireSession();
}

function emailBearerMatches(request: Request): boolean {
  const expected = process.env.EMAIL_QUEUE_TOKEN?.trim() ?? "";
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  if (!match?.[1]) return false;
  return passwordsMatch(match[1], expected);
}
