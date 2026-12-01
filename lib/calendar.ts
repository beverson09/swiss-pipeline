const ZONE = "America/New_York";

export function zonedParts(now: number, timeZone = ZONE): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(now));
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { year: read("year"), month: read("month"), day: read("day") };
}

export function calendarDay(now: number, timeZone = ZONE): string {
  const { year, month, day } = zonedParts(now, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function dateOnly(iso: string | null | undefined, timeZone = ZONE): string | null {
  if (!iso) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (match && iso.length === 10) return match[1] ?? null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return match?.[1] ?? null;
  return calendarDay(parsed, timeZone);
}

export function shiftDay(day: string, delta: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (date ?? 1) + delta));
  return next.toISOString().slice(0, 10);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, month - 1, day);
  return Math.floor((current - start) / 86_400_000) + 1;
}

export function daysInYear(year: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return leap ? 366 : 365;
}

export function paceFraction(now: number, period: "month" | "year", timeZone = ZONE): number {
  const parts = zonedParts(now, timeZone);
  if (period === "month") return parts.day / daysInMonth(parts.year, parts.month);
  return dayOfYear(parts.year, parts.month, parts.day) / daysInYear(parts.year);
}

export function inPeriod(iso: string | null | undefined, now: number, period: "month" | "year", timeZone = ZONE): boolean {
  const day = dateOnly(iso, timeZone);
  if (!day) return false;
  const today = zonedParts(now, timeZone);
  const [year, month] = day.split("-").map(Number);
  if (year !== today.year) return false;
  if (period === "year") return true;
  return month === today.month;
}
