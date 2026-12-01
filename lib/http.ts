import { NotionError, PipelineError } from "./errors";

export function errorResponse(error: unknown): Response {
  if (error instanceof PipelineError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof NotionError) {
    return Response.json({ error: error.message }, { status: 502 });
  }
  console.error(error);
  return Response.json({ error: "The pipeline could not be loaded." }, { status: 500 });
}

export function requestOrigin(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const host = forwarded.split(",")[0]?.trim() ?? "";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return host ? `${proto}://${host}` : "";
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
