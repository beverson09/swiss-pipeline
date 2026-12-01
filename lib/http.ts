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

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
