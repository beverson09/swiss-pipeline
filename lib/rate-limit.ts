type Bucket = { count: number; resetAt: number };

export function allowAttempt(
  buckets: Map<string, Bucket>,
  key: string,
  now: number,
  limit = 8,
  windowMs = 10 * 60 * 1000,
): boolean {
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "local";
}
