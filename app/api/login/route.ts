import { cookies } from "next/headers";
import { passwordsMatch, rejectsCrossSite, SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { readJson } from "@/lib/http";
import { isRecord } from "@/lib/notion-map";
import { allowAttempt, clientIp } from "@/lib/rate-limit";

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return Response.json({ error: "Sign-in has to come from this site." }, { status: 403 });
  }
  const config = getConfig();
  if (config.kind === "misconfigured") {
    return Response.json({ error: config.message }, { status: 503 });
  }
  if (!allowAttempt(attempts, clientIp(request), Date.now())) {
    return Response.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
  }
  const body = await readJson(request);
  const password = isRecord(body) && typeof body.password === "string" ? body.password : "";
  if (password.length === 0 || password.length > 200 || !passwordsMatch(password, config.password)) {
    return Response.json({ error: "That password does not match." }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(config.password), sessionCookieOptions());
  return Response.json({ ok: true, mode: config.kind });
}
