import type {
  BaseProperty,
  BasePropertyType,
  BaseRow,
  BaseViewConfig,
  RowHeight,
} from "@/features/bases/types";

export const ROW_HEIGHTS: Record<RowHeight, number> = {
  short: 32,
  medium: 40,
  tall: 56,
  extraTall: 88,
};

/** Every field starts at the same width, as the reference grid does. */
export const DEFAULT_FIELD_WIDTH: Record<BasePropertyType, number> = {
  text: 150,
  longText: 150,
  number: 150,
  checkbox: 150,
  select: 150,
  multiSelect: 150,
  date: 150,
  url: 150,
  email: 150,
  person: 150,
  relation: 180,
  formula: 150,
  createdTime: 150,
  updatedTime: 150,
  createdBy: 150,
  updatedBy: 150,
};

export const PRIMARY_FIELD_WIDTH = 150;

/** Byte order, like the `COLLATE "C"` the server orders positions by. */
export function comparePositions(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function getFieldWidth(
  property: BaseProperty,
  config: BaseViewConfig,
): number {
  const width = config.fields?.[property.id]?.width;
  if (typeof width === "number" && width >= 48 && width <= 1200) return width;
  return property.isPrimary
    ? PRIMARY_FIELD_WIDTH
    : DEFAULT_FIELD_WIDTH[property.type] ?? 180;
}

export function getRowHeight(config: BaseViewConfig): number {
  return ROW_HEIGHTS[config.rowHeight ?? "short"] ?? ROW_HEIGHTS.short;
}

export function getVisibleProperties(
  properties: BaseProperty[],
  config: BaseViewConfig,
): BaseProperty[] {
  return properties.filter((property) => !config.fields?.[property.id]?.hidden);
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

export function formatNumber(
  value: number,
  options: Record<string, any> | null | undefined,
): string {
  const precision = Number.isInteger(options?.precision)
    ? Math.min(Math.max(Number(options?.precision), 0), 8)
    : 0;
  const format = options?.format ?? "number";
  const key = `${format}:${precision}`;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    const shared: Intl.NumberFormatOptions = {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    };
    if (format === "percent") {
      formatter = new Intl.NumberFormat("en-US", {
        ...shared,
        style: "percent",
      });
    } else {
      formatter = new Intl.NumberFormat("en-US", shared);
    }
    numberFormatters.set(key, formatter);
  }
  const shown = format === "percent" ? value / 100 : value;
  const text = formatter.format(shown);
  return format === "currency"
    ? `${options?.currencySymbol || "¥"}${text}`
    : text;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** A stored date (`YYYY-MM-DD` or an ISO string) as the user sees it. */
export function formatDate(
  value: unknown,
  includeTime: boolean | undefined,
): string {
  if (typeof value !== "string" || !value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (!includeTime) return day;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** What goes into `<input type="date">` / `<input type="datetime-local">`. */
export function toDateInputValue(
  value: unknown,
  includeTime: boolean | undefined,
): string {
  if (typeof value !== "string" || !value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return includeTime ? `${value}T00:00` : value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return includeTime
    ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
    : day;
}

const TRUTHY = new Set([
  "true",
  "yes",
  "y",
  "1",
  "on",
  "是",
  "√",
  "✓",
  "✔",
  "x",
  "checked",
]);

export function parseCheckbox(text: string): boolean {
  return TRUTHY.has(text.trim().toLowerCase());
}

export function parseNumber(text: string): number | null {
  const cleaned = text.replace(/[¥$€£,\s%]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function parseDate(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(trimmed);
  if (match) {
    const [, y, m, d] = match;
    const month = Number(m);
    const day = Number(d);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${y}-${pad(month)}-${pad(day)}`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Splits a pasted or typed list of option names. */
export function splitChoiceNames(text: string): string[] {
  return text
    .split(/[,，、;\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function getCellValue(
  row: BaseRow | undefined,
  propertyId: string,
): unknown {
  return row?.cells?.[propertyId];
}

export function makeChoiceId(): string {
  const alphabet =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let id = "opt";
  for (let i = 0; i < 9; i += 1) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return id;
}

/** A name that is not taken yet: 文本, 文本 2, 文本 3 … */
export function uniqueName(base: string, taken: string[]): string {
  const lower = new Set(taken.map((name) => name.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base} ${i}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${Date.now()}`;
}
