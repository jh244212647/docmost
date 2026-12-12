import type {
  BaseProperty,
  BasePropertyType,
  BaseRow,
  BaseUser,
  RelationInfo,
} from "@/features/bases/types";
import { getChoices } from "@/features/bases/utils/colors";
import { formatNumber } from "@/features/bases/utils/format";
import {
  evaluateFormula,
  FormulaError,
  parseFormula,
  type FormulaErrorCode,
  type FormulaNode,
  type FormulaValue,
} from "@/features/bases/utils/formula";

/**
 * What a field holds in a record. Most fields keep their value in the
 * record's cells; a formula computes it from the other fields, and the
 * fields the server fills in come from the record itself.
 */

/** The fields whose value the user cannot type: the server or a formula has it. */
export const READ_ONLY_TYPES: BasePropertyType[] = [
  "formula",
  "createdTime",
  "updatedTime",
  "createdBy",
  "updatedBy",
];

export function isReadOnlyType(type: BasePropertyType): boolean {
  return READ_ONLY_TYPES.includes(type);
}

export interface FormulaResult {
  value: FormulaValue;
  error: FormulaErrorCode | null;
}

/** Everything a formula needs to read the fields of a record. */
export interface BaseContext {
  properties: BaseProperty[];
  rows: BaseRow[];
  users: BaseUser[];
  relations: Record<string, RelationInfo>;
  /** Formula results, by record and field, for as long as the context lives. */
  cache: Map<string, FormulaResult>;
}

export function makeContext(input: {
  properties: BaseProperty[];
  rows: BaseRow[];
  users?: BaseUser[];
  relations?: Record<string, RelationInfo>;
}): BaseContext {
  return {
    properties: input.properties,
    rows: input.rows,
    users: input.users ?? [],
    relations: input.relations ?? {},
    cache: new Map(),
  };
}

// ───────────────────────────── people ─────────────────────────────

export function userLabel(user: BaseUser | undefined): string {
  if (!user) return "";
  return user.name?.trim() || user.email?.trim() || "";
}

/** The letters on a person's avatar when they have no picture. */
export function userInitials(label: string): string {
  const text = label.trim();
  if (!text) return "?";
  // A name in Chinese or Japanese is shown by its first character.
  if (/[぀-ヿ㐀-鿿]/.test(text[0])) return text[0];
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  return text.slice(0, 2).toUpperCase();
}

const AVATAR_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

/** A colour for a person's avatar, the same for the same person everywhere. */
export function userColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function findUser(
  users: BaseUser[],
  id: string,
): BaseUser | undefined {
  return users.find((user) => user.id === id);
}

// ───────────────────────────── relations ─────────────────────────────

/** The titles of the records a relation cell points at, in the order stored. */
export function relationTitles(
  info: RelationInfo | undefined,
  value: unknown,
): string[] {
  const ids = Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : typeof value === "string" && value
      ? [value]
      : [];
  if (!info) return [];
  return ids
    .map((id) => info.rows.find((row) => row.id === id))
    .filter((row): row is { id: string; title: string } => !!row)
    .map((row) => row.title || "…");
}

// ───────────────────────────── values ─────────────────────────────

const parseCache = new Map<string, FormulaNode | FormulaError>();

function parseCached(expression: string): FormulaNode {
  const cached = parseCache.get(expression);
  if (cached instanceof FormulaError) throw cached;
  if (cached) return cached;
  try {
    const tree = parseFormula(expression);
    if (parseCache.size > 500) parseCache.clear();
    parseCache.set(expression, tree);
    return tree;
  } catch (err) {
    const error =
      err instanceof FormulaError
        ? err
        : new FormulaError("#ERROR", "The formula cannot be read");
    parseCache.set(expression, error);
    throw error;
  }
}

function findProperty(
  properties: BaseProperty[],
  name: string,
): BaseProperty | undefined {
  const wanted = name.trim().toLowerCase();
  return (
    properties.find((property) => property.name === name) ??
    properties.find((property) => property.name.toLowerCase() === wanted)
  );
}

function asIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === "string");
  }
  return typeof value === "string" && value ? [value] : [];
}

/** A field's value as a formula reads it: names, titles and plain numbers. */
function formulaValue(
  row: BaseRow,
  property: BaseProperty,
  ctx: BaseContext,
  visiting: Set<string>,
): FormulaValue {
  const raw = cellValue(row, property, ctx, visiting);
  if (raw === null || raw === undefined || raw === "") return null;

  switch (property.type) {
    case "number":
    case "formula": {
      if (typeof raw === "number") return raw;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }
    case "checkbox":
      return raw === true;
    case "select": {
      const choices = getChoices(property.typeOptions);
      return choices.find((choice) => choice.id === raw)?.name ?? null;
    }
    case "multiSelect": {
      const choices = getChoices(property.typeOptions);
      return asIds(raw)
        .map((id) => choices.find((choice) => choice.id === id)?.name)
        .filter((name): name is string => !!name);
    }
    case "person":
    case "createdBy":
    case "updatedBy":
      return asIds(raw).map(
        (id) => userLabel(findUser(ctx.users, id)) || id,
      );
    case "relation":
      return relationTitles(ctx.relations[property.id], raw);
    default:
      return typeof raw === "string" ? raw : String(raw);
  }
}

function formulaResult(
  row: BaseRow,
  property: BaseProperty,
  ctx: BaseContext,
  visiting: Set<string>,
): FormulaResult {
  // The expression is part of the key: editing a formula must not read what
  // the previous one gave.
  const key = `${row.id}|${property.id}|${String(property.typeOptions?.expression ?? "")}`;
  const cached = ctx.cache.get(key);
  if (cached) return cached;
  if (visiting.has(key)) return { value: null, error: "#CIRCULAR" };

  visiting.add(key);
  let result: FormulaResult;
  try {
    const tree = parseCached(String(property.typeOptions?.expression ?? ""));
    const value = evaluateFormula(tree, (name) => {
      const target = findProperty(ctx.properties, name);
      if (!target) {
        throw new FormulaError("#REF", `No field is named "${name}"`);
      }
      if (target.type === "formula") {
        const nested = formulaResult(row, target, ctx, visiting);
        if (nested.error) {
          throw new FormulaError(nested.error, `Field "${name}" has an error`);
        }
      }
      return formulaValue(row, target, ctx, visiting);
    });
    result = { value, error: null };
  } catch (err) {
    result = {
      value: null,
      error: err instanceof FormulaError ? err.code : "#ERROR",
    };
  }
  visiting.delete(key);
  ctx.cache.set(key, result);
  return result;
}

/**
 * The value of a field in a record. `ctx` is needed only by a formula; the
 * `visiting` set is what makes a formula that reads itself show #CIRCULAR.
 */
export function cellValue(
  row: BaseRow,
  property: BaseProperty,
  ctx?: BaseContext,
  visiting: Set<string> = new Set(),
): unknown {
  switch (property.type) {
    case "createdTime":
      return row.createdAt;
    case "updatedTime":
      return row.updatedAt;
    case "createdBy":
      return row.creatorId;
    case "updatedBy":
      return row.lastUpdatedById;
    case "formula": {
      if (!ctx) return undefined;
      const result = formulaResult(row, property, ctx, visiting);
      return result.error ?? result.value;
    }
    default:
      return row.cells?.[property.id];
  }
}

/** The formula's own result: its value, or the code of what went wrong. */
export function formulaCell(
  row: BaseRow,
  property: BaseProperty,
  ctx: BaseContext,
): FormulaResult {
  return formulaResult(row, property, ctx, new Set());
}

export type FormulaDisplayKind = "text" | "number" | "boolean" | "error";

/** How a formula's result reads in a cell. */
export function formulaDisplay(
  property: BaseProperty,
  result: FormulaResult,
): { kind: FormulaDisplayKind; text: string } {
  if (result.error) return { kind: "error", text: result.error };
  const { value } = result;
  if (typeof value === "number") {
    return {
      kind: "number",
      text: formatNumber(value, {
        precision: Number.isInteger(property.typeOptions?.precision)
          ? property.typeOptions.precision
          : 0,
        format: "number",
      }),
    };
  }
  if (typeof value === "boolean") {
    return { kind: "boolean", text: value ? "true" : "false" };
  }
  if (value === null || value === undefined) return { kind: "text", text: "" };
  if (Array.isArray(value)) {
    return { kind: "text", text: value.map((item) => String(item ?? "")).join(", ") };
  }
  return { kind: "text", text: String(value) };
}

/**
 * What a formula's results look like, for the field's result type: a number
 * when every record gives one, a checkbox when every record gives true or
 * false, a date when every record gives a day, text otherwise.
 */
export function inferFormulaType(
  property: BaseProperty,
  rows: BaseRow[],
  ctx: BaseContext,
): "text" | "number" | "checkbox" | "date" {
  const results = rows
    .slice(0, 50)
    .map((row) => formulaCell(row, property, ctx))
    .filter((result) => !result.error && result.value !== null);
  if (!results.length) return "text";
  if (results.every((result) => typeof result.value === "number")) return "number";
  if (results.every((result) => typeof result.value === "boolean")) return "checkbox";
  if (
    results.every(
      (result) =>
        typeof result.value === "string" &&
        /^\d{4}-\d{2}-\d{2}(T|$)/.test(result.value),
    )
  ) {
    return "date";
  }
  return "text";
}
