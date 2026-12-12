/**
 * Calendar days, in the viewer's own time zone. A date field without a time
 * is stored as `YYYY-MM-DD`, which `new Date()` reads as UTC midnight — a day
 * early west of Greenwich — so such values are split by hand here.
 */

const MS_PER_DAY = 86_400_000;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function parseDay(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function formatDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** The Monday of the week a day is in. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/** The Sunday of the week a day is in. */
export function endOfWeek(date: Date): Date {
  return addDays(startOfWeek(date), 6);
}

/** The stored value for a day: the same time of day when the field has one. */
export function valueForDay(
  property: { typeOptions?: Record<string, any> | null },
  current: unknown,
  day: Date,
): string {
  if (
    property.typeOptions?.includeTime === true &&
    typeof current === "string" &&
    !/^\d{4}-\d{2}-\d{2}$/.test(current)
  ) {
    const parsed = new Date(current);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        parsed.getHours(),
        parsed.getMinutes(),
      ).toISOString();
    }
  }
  return formatDay(day);
}

/** Whole days from `b` to `a`; negative when `a` is the earlier day. */
export function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / MS_PER_DAY);
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function isSameDay(a: Date, b: Date): boolean {
  return diffDays(a, b) === 0;
}
