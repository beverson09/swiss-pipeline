export class PipelineError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "PipelineError";
    this.status = status;
  }
}

export class NotionError extends Error {
  status: number;
  code: string | null;

  constructor(status: number, body: string) {
    super(notionMessage(status, body));
    this.name = "NotionError";
    this.status = status;
    this.code = codeFromBody(body);
  }
}

export const SHARE_DATABASE_MESSAGE = "Share this database with the Swiss-pipeline connection.";

export function unsharedDatabase(error: unknown): PipelineError | null {
  if (error instanceof NotionError && (error.code === "object_not_found" || error.status === 404)) {
    return new PipelineError(SHARE_DATABASE_MESSAGE, 404);
  }
  return null;
}

function notionMessage(status: number, body: string): string {
  if (status === 401) {
    return "Notion rejected the integration token. Create a new internal integration secret and update NOTION_TOKEN.";
  }
  if (status === 403) {
    return "Notion refused this request. Share the database with the integration and try again.";
  }
  if (status === 404) {
    return "Notion could not find that database. Check the data source ID, and share the database with the integration.";
  }
  if (status === 429) {
    return "Notion is rate limiting requests. Wait a moment and reload the board.";
  }
  const parsed = messageFromBody(body);
  if (parsed) return parsed;
  return "Notion returned an unexpected error. The board was not changed.";
}

function codeFromBody(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === "object" && parsed !== null && "code" in parsed && typeof parsed.code === "string") {
      return parsed.code;
    }
  } catch {
    return null;
  }
  return null;
}

function messageFromBody(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === "object" && parsed !== null && "message" in parsed && typeof parsed.message === "string") {
      return parsed.message;
    }
  } catch {
    return null;
  }
  return null;
}
