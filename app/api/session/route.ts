import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { getConfig } from "@/lib/config";

export async function GET() {
  const config = getConfig();
  if (config.kind === "misconfigured") {
    return Response.json({ state: "misconfigured", message: config.message });
  }
  const jar = await cookies();
  const authenticated = verifySession(jar.get(SESSION_COOKIE)?.value, config.password);
  return Response.json({
    state: authenticated ? "ready" : "login",
    mode: config.kind,
    hint: config.kind === "demo" && config.usingDefaultPassword ? "swiss-demo" : undefined,
  });
}
