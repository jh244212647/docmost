import type {
  BaseProperty,
  BasePropertyType,
  BaseRow,
  BaseViewConfig,
  FilterOperator,
  ColorRule,
  FilterRule,
  SortRule,
  StatisticKind,
} from "@/features/bases/types";
import { getChoices } from "@/features/bases/utils/colors";
import {
  cellValue,
  findUser,
  relationTitles,
  userLabel,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { formatDate, formatNumber } from "@/features/bases/utils/format";

/**
 * What a view does to the records before it draws them: filters, then sorts.
 * Every view (grid, kanban, gantt …) shows the same processed records, so a
 * filter set in one is the filter in all of them.
 *
 * The functions that read a field take a `ctx`; it is what a formula needs
 * to compute its value, and what names the people and records a cell holds.
 */

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const asText = (value: unknown): string =>
  typeof value === "string" ? value.trim().toLowerCase() : String(value ?? "").trim().toLowerCase();

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const num = Number(value.trim());
  return Number.isFinite(num) ? num : null;
};

const asIds = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string");
  return typeof value === "string" && value ? [value] : [];
};

/** The calendar day a value falls on, as `YYYY-MM-DD`; "" when it has none. */
const asDay = (value: unknown): string => formatDate(value, false);

const isDateType = (type: BasePropertyType) =>
  type === "date" || type === "createdTime" || type === "updatedTime";

export const isPersonType = (type: BasePropertyType) =>
  type === "person" || type === "createdBy" || type === "updatedBy";

/** How a value reads when it is sorted or grouped: names, not ids. */
function labelOf(
  property: BaseProperty,
  value: unknown,
  ctx: BaseContext | undefined,
): string {
  if (isEmptyValue(value)) return "";
  switch (property.type) {
    case "person":
    case "createdBy":
    case "updatedBy":
      return asIds(value)
        .map((id) => userLabel(findUser(ctx?.users ?? [], id)) || id)
        .join(", ");
    case "relation":
      return relationTitles(ctx?.relations[property.id], value).join(", ");
    case "date":
    case "createdTime":
    case "updatedTime":
      return asDay(value);
    default:
      return typeof value === "string" ? value : String(value);
  }
}

// ───────────────────────────── filters ─────────────────────────────

const TEXT_OPERATORS: FilterOperator[] = [
  "contains",
  "doesNotContain",
  "is",
  "isNot",
  "isEmpty",
  "isNotEmpty",
];

const DATE_OPERATORS: FilterOperator[] = [
  "dateIs",
  "dateBefore",
  "dateAfter",
  "dateOnOrBefore",
  "dateOnOrAfter",
  "isEmpty",
  "isNotEmpty",
];

const LINK_OPERATORS: FilterOperator[] = [
  "isAnyOf",
  "isNoneOf",
  "isEmpty",
  "isNotEmpty",
];

export const FILTER_OPERATORS: Record<BasePropertyType, FilterOperator[]> = {
  text: TEXT_OPERATORS,
  longText: TEXT_OPERATORS,
  url: TEXT_OPERATORS,
  email: TEXT_OPERATORS,
  number: ["eq", "neq", "gt", "gte", "lt", "lte", "isEmpty", "isNotEmpty"],
  checkbox: ["isChecked", "isUnchecked"],
  select: ["is", "isNot", "isEmpty", "isNotEmpty"],
  multiSelect: LINK_OPERATORS,
  date: DATE_OPERATORS,
  person: LINK_OPERATORS,
  relation: LINK_OPERATORS,
  formula: [
    "contains",
    "doesNotContain",
    "is",
    "isNot",
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "isEmpty",
    "isNotEmpty",
  ],
  createdTime: DATE_OPERATORS,
  updatedTime: DATE_OPERATORS,
  createdBy: LINK_OPERATORS,
  updatedBy: LINK_OPERATORS,
};

export const FILTER_OPERATOR_LABELS: Record<FilterOperator, string> = {
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
  contains: "contains",
  doesNotContain: "does not contain",
  is: "is",
  isNot: "is not",
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  isChecked: "is checked",
  isUnchecked: "is unchecked",
  isAnyOf: "is any of",
  isNoneOf: "is none of",
  dateIs: "is",
  dateBefore: "is before",
  dateAfter: "is after",
  dateOnOrBefore: "is on or before",
  dateOnOrAfter: "is on or after",
};

export function operatorNeedsValue(operator: FilterOperator): boolean {
  return (
    operator !== "isEmpty" &&
    operator !== "isNotEmpty" &&
    operator !== "isChecked" &&
    operator !== "isUnchecked"
  );
}

/** The first operator of a field's list: the one a new condition starts with. */
export function defaultOperator(property: BaseProperty): FilterOperator {
  return FILTER_OPERATORS[property.type][0];
}

export function matchesFilter(
  property: BaseProperty,
  value: unknown,
  rule: FilterRule,
): boolean {
  const operator = rule.operator;
  if (operator === "isEmpty") return isEmptyValue(value);
  if (operator === "isNotEmpty") return !isEmptyValue(value);

  switch (operator) {
    case "contains":
      return asText(value).includes(asText(rule.value));
    case "doesNotContain":
      return !asText(value).includes(asText(rule.value));
    case "is":
      return property.type === "select"
        ? value === rule.value
        : asText(value) === asText(rule.value);
    case "isNot":
      return property.type === "select"
        ? value !== rule.value
        : asText(value) !== asText(rule.value);
    case "eq":
    case "neq":
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const left = asNumber(value);
      const right = asNumber(rule.value);
      if (left === null || right === null) return false;
      if (operator === "eq") return left === right;
      if (operator === "neq") return left !== right;
      if (operator === "gt") return left > right;
      if (operator === "gte") return left >= right;
      if (operator === "lt") return left < right;
      return left <= right;
    }
    case "isChecked":
      return value === true;
    case "isUnchecked":
      return value !== true;
    case "isAnyOf":
      return asIds(rule.value).some((id) => asIds(value).includes(id));
    case "isNoneOf":
      return !asIds(rule.value).some((id) => asIds(value).includes(id));
    case "dateIs":
    case "dateBefore":
    case "dateAfter":
    case "dateOnOrBefore":
    case "dateOnOrAfter": {
      const day = asDay(value);
      const wanted = asDay(rule.value);
      if (!day || !wanted) return false;
      if (operator === "dateIs") return day === wanted;
      if (operator === "dateBefore") return day < wanted;
      if (operator === "dateAfter") return day > wanted;
      if (operator === "dateOnOrBefore") return day <= wanted;
      return day >= wanted;
    }
    default:
      return true;
  }
}

/**
 * The colours the first colour rule that matches a cell gives it: a rule
 * paints the cells of its own field.
 */
export function cellColors(
  rules: ColorRule[] | undefined,
  property: BaseProperty,
  value: unknown,
): { bg?: string; text?: string } | undefined {
  for (const rule of rules ?? []) {
    if (rule.propertyId !== property.id) continue;
    if (!rule.bg && !rule.text) continue;
    if (matchesFilter(property, value, rule)) {
      return { bg: rule.bg, text: rule.text };
    }
  }
  return undefined;
}

export function applyFilters(
  rows: BaseRow[],
  properties: BaseProperty[],
  config: BaseViewConfig,
  ctx?: BaseContext,
): BaseRow[] {
  const byId = new Map(properties.map((property) => [property.id, property]));
  const rules = (config.filters ?? []).filter((rule) => byId.has(rule.propertyId));
  if (!rules.length) return rows;

  const any = config.filterConjunction === "or";
  const test = (row: BaseRow) => {
    const results = rules.map((rule) => {
      const property = byId.get(rule.propertyId)!;
      return matchesFilter(property, cellValue(row, property, ctx), rule);
    });
    return any ? results.some(Boolean) : results.every(Boolean);
  };
  return rows.filter(test);
}

// ───────────────────────────── sorting ─────────────────────────────

/** Empty values sort last, whichever direction the rule is in. */
function compareValues(
  property: BaseProperty,
  a: unknown,
  b: unknown,
  ctx: BaseContext | undefined,
): number {
  const aEmpty = isEmptyValue(a);
  const bEmpty = isEmptyValue(b);
  if (aEmpty || bEmpty) return aEmpty && bEmpty ? 0 : aEmpty ? 1 : -1;

  switch (property.type) {
    case "number":
      return (asNumber(a) ?? 0) - (asNumber(b) ?? 0);
    case "checkbox":
      return (a === true ? 1 : 0) - (b === true ? 1 : 0);
    case "date":
    case "createdTime":
    case "updatedTime":
      return (asDay(a) || "").localeCompare(asDay(b) || "");
    case "select":
    case "multiSelect": {
      const choices = getChoices(property.typeOptions);
      const rank = (value: unknown) => {
        const first = asIds(value)[0];
        const index = choices.findIndex((choice) => choice.id === first);
        return index < 0 ? choices.length : index;
      };
      return rank(a) - rank(b);
    }
    case "formula":
      // A formula can give numbers or text; numbers are compared as numbers.
      if (typeof a === "number" && typeof b === "number") return a - b;
      return asText(a).localeCompare(asText(b), undefined, {
        numeric: true,
        sensitivity: "base",
      });
    default:
      return labelOf(property, a, ctx).localeCompare(labelOf(property, b, ctx), undefined, {
        numeric: true,
        sensitivity: "base",
      });
  }
}

export function applySorts(
  rows: BaseRow[],
  properties: BaseProperty[],
  config: BaseViewConfig,
  ctx?: BaseContext,
): BaseRow[] {
  const byId = new Map(properties.map((property) => [property.id, property]));
  const rules = (config.sorts ?? []).filter((rule) => byId.has(rule.propertyId));
  if (!rules.length) return rows;

  return [...rows].sort((a, b) => {
    for (const rule of rules) {
      const property = byId.get(rule.propertyId)!;
      const result = compareValues(
        property,
        cellValue(a, property, ctx),
        cellValue(b, property, ctx),
        ctx,
      );
      if (result) return rule.desc ? -result : result;
    }
    return 0;
  });
}

export function applyView(
  rows: BaseRow[],
  properties: BaseProperty[],
  config: BaseViewConfig,
  ctx?: BaseContext,
): BaseRow[] {
  return applySorts(
    applyFilters(rows, properties, config, ctx),
    properties,
    config,
    ctx,
  );
}

// ───────────────────────────── grouping ─────────────────────────────

export const GROUPABLE_TYPES: BasePropertyType[] = [
  "select",
  "multiSelect",
  "checkbox",
  "person",
  "createdBy",
  "updatedBy",
  "text",
  "longText",
  "url",
  "email",
  "number",
  "date",
  "createdTime",
  "updatedTime",
];

export function canGroupBy(property: BaseProperty): boolean {
  return GROUPABLE_TYPES.includes(property.type);
}

/** More distinct values than this are gathered in one last group. */
const MAX_GROUPS = 200;
/** The key of the group that holds what did not get a group of its own. */
export const OTHER_GROUP_KEY = "__other__";

export interface RowGroup {
  /** The choice or person id, the value itself, or "" for "no value". */
  key: string;
  /** The group's name; the empty group has none, its label is up to the view. */
  label: string;
  color?: string;
  /** What a record dropped into the group gets for the grouping field. */
  value: unknown;
  rows: BaseRow[];
}

/** Whether a record can be in several groups of a field at once. */
export function isMultiValued(property: BaseProperty): boolean {
  return (
    property.type === "multiSelect" ||
    (property.type === "person" && property.typeOptions?.multiple === true)
  );
}

/**
 * The records in groups by the values of a field. A group can be empty: a
 * choice nobody picked, or the group of the records without a value.
 */
export function groupRows(
  rows: BaseRow[],
  property: BaseProperty,
  ctx?: BaseContext,
): RowGroup[] {
  if (property.type === "checkbox") {
    return [
      {
        key: "true",
        label: "Checked",
        value: true,
        rows: rows.filter((row) => cellValue(row, property, ctx) === true),
      },
      {
        key: "false",
        label: "Unchecked",
        value: false,
        rows: rows.filter((row) => cellValue(row, property, ctx) !== true),
      },
    ];
  }

  if (property.type === "select" || property.type === "multiSelect") {
    const choices = getChoices(property.typeOptions);
    const groups: RowGroup[] = choices.map((choice) => ({
      key: choice.id,
      label: choice.name,
      color: choice.color,
      value: choice.id,
      rows: rows.filter((row) =>
        asIds(cellValue(row, property, ctx)).includes(choice.id),
      ),
    }));
    groups.push({
      key: "",
      label: "",
      value: null,
      rows: rows.filter((row) => {
        const ids = asIds(cellValue(row, property, ctx));
        return !ids.some((id) => choices.some((choice) => choice.id === id));
      }),
    });
    return groups;
  }

  // Every other field groups by its distinct values. A record with several
  // values (a person field that takes many) is in each of their groups.
  const multi = isMultiValued(property);
  const buckets = new Map<string, { value: unknown; label: string; rows: BaseRow[] }>();
  const empty: BaseRow[] = [];
  const keyOf = (value: unknown) => {
    if (isPersonType(property.type)) return `p:${String(value)}`;
    if (isDateType(property.type)) return `d:${asDay(value)}`;
    if (property.type === "number") return `n:${String(value)}`;
    return `t:${String(value)}`;
  };

  for (const row of rows) {
    const raw = cellValue(row, property, ctx);
    const values = multi ? asIds(raw) : [raw];
    const filled = values.filter((value) => !isEmptyValue(value));
    if (!filled.length) {
      empty.push(row);
      continue;
    }
    for (const value of filled) {
      const key = keyOf(value);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          value,
          label: isPersonType(property.type)
            ? userLabel(findUser(ctx?.users ?? [], String(value))) || String(value)
            : labelOf(property, value, ctx),
          rows: [],
        };
        buckets.set(key, bucket);
      }
      bucket.rows.push(row);
    }
  }

  const groups: RowGroup[] = [...buckets].map(([key, bucket]) => ({
    key,
    label: bucket.label,
    value: bucket.value,
    rows: bucket.rows,
  }));
  groups.sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" }),
  );

  if (groups.length > MAX_GROUPS) {
    const rest = groups.slice(MAX_GROUPS);
    groups.length = MAX_GROUPS;
    groups.push({
      key: OTHER_GROUP_KEY,
      label: "Other",
      value: undefined,
      rows: rest.flatMap((group) => group.rows),
    });
  }
  groups.push({ key: "", label: "", value: null, rows: empty });
  return groups;
}

/** What a record gets for the grouping field when it is dropped into a group. */
export function valueForGroup(
  property: BaseProperty,
  group: RowGroup,
  current: unknown,
): unknown {
  if (group.key === OTHER_GROUP_KEY) return current;
  if (property.type === "checkbox" || property.type === "select") return group.value;
  if (isMultiValued(property)) {
    // A record can be in several groups: keep the other values.
    if (group.key === "") return null;
    const ids = asIds(current).filter((id) => id !== group.value);
    return [...ids, group.value];
  }
  return group.value ?? null;
}

// ─────────────────────────── statistics ───────────────────────────

const COUNT_STATISTICS: StatisticKind[] = ["count", "filled", "empty", "unique"];

export const STATISTICS: Record<BasePropertyType, StatisticKind[]> = {
  text: COUNT_STATISTICS,
  longText: COUNT_STATISTICS,
  url: COUNT_STATISTICS,
  email: COUNT_STATISTICS,
  number: [...COUNT_STATISTICS, "sum", "avg", "min", "max"],
  checkbox: ["count", "filled", "empty"],
  select: COUNT_STATISTICS,
  multiSelect: COUNT_STATISTICS,
  date: [...COUNT_STATISTICS, "min", "max"],
  person: COUNT_STATISTICS,
  relation: COUNT_STATISTICS,
  formula: ["count", "filled", "empty"],
  createdTime: [...COUNT_STATISTICS, "min", "max"],
  updatedTime: [...COUNT_STATISTICS, "min", "max"],
  createdBy: COUNT_STATISTICS,
  updatedBy: COUNT_STATISTICS,
};

export const STATISTIC_LABELS: Record<StatisticKind, string> = {
  count: "Count",
  filled: "Filled",
  empty: "Empty",
  unique: "Unique",
  sum: "Sum",
  avg: "Average",
  min: "Min",
  max: "Max",
};

export function computeStatistic(
  property: BaseProperty,
  rows: BaseRow[],
  kind: StatisticKind,
  ctx?: BaseContext,
): string {
  const values = rows.map((row) => cellValue(row, property, ctx));
  const filled = values.filter((value) => !isEmptyValue(value));

  switch (kind) {
    case "count":
      return String(rows.length);
    case "filled":
      return String(filled.length);
    case "empty":
      return String(rows.length - filled.length);
    case "unique":
      return String(
        new Set(
          property.type === "multiSelect" ||
            property.type === "person" ||
            property.type === "relation" ||
            isPersonType(property.type)
            ? filled.flatMap(asIds)
            : filled.map((value) => JSON.stringify(value)),
        ).size,
      );
    case "sum":
    case "avg": {
      const numbers = filled
        .map(asNumber)
        .filter((num): num is number => num !== null);
      if (!numbers.length) return "";
      const total = numbers.reduce((sum, num) => sum + num, 0);
      return formatNumber(
        kind === "sum" ? total : total / numbers.length,
        property.typeOptions,
      );
    }
    case "min":
    case "max": {
      if (!filled.length) return "";
      if (isDateType(property.type)) {
        const days = filled.map(asDay).filter(Boolean).sort();
        return days[kind === "min" ? 0 : days.length - 1] ?? "";
      }
      const numbers = filled
        .map(asNumber)
        .filter((num): num is number => num !== null)
        .sort((a, b) => a - b);
      if (!numbers.length) return "";
      return formatNumber(
        numbers[kind === "min" ? 0 : numbers.length - 1],
        property.typeOptions,
      );
    }
    default:
      return "";
  }
}

export function getRules<T extends { propertyId: string }>(
  rules: T[] | undefined,
  properties: BaseProperty[],
): T[] {
  const ids = new Set(properties.map((property) => property.id));
  return (rules ?? []).filter((rule) => ids.has(rule.propertyId));
}

export function makeRuleId(): string {
  return `r${Math.random().toString(36).slice(2, 10)}`;
}

export type { SortRule };
