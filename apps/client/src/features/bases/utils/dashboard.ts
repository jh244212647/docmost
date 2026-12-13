import type { TFunction } from "i18next";
import type {
  BaseProperty,
  BaseRow,
  DashboardWidget,
  DashboardWidgetType,
} from "@/features/bases/types";
import {
  getChoices,
  getChoiceSolid,
} from "@/features/bases/utils/colors";
import {
  cellValue,
  findUser,
  userColor,
  userLabel,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { formatDate } from "@/features/bases/utils/format";
import {
  groupRows,
  isEmptyValue,
  isPersonType,
} from "@/features/bases/utils/view-engine";

/**
 * What the widgets of a dashboard need to know about the records: the
 * groups of a field (its categories) and the parts each group is made of
 * (its series).
 */

/** The colours a series without colours of its own takes, in turn. */
export const SERIES_COLORS = [
  "#ff7d4d",
  "#9fda6b",
  "#5b8ff9",
  "#ffc60a",
  "#b37feb",
  "#3fc7c0",
  "#f78fb3",
  "#a6a7a9",
];

/** More distinct values than this are not told apart in a chart. */
const MAX_SERIES = 12;

export interface Series {
  key: string;
  label: string;
  color: string;
  userId?: string;
}

export interface Category {
  key: string;
  label: string;
  color?: string;
  userId?: string;
  rows: BaseRow[];
}

const asIds = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : typeof value === "string" && value
      ? [value]
      : [];

const isDateType = (type: BasePropertyType) =>
  type === "date" || type === "createdTime" || type === "updatedTime";

type BasePropertyType = BaseProperty["type"];

/** The series a value belongs to. */
export function seriesKeys(
  property: BaseProperty,
  value: unknown,
): string[] {
  if (isEmptyValue(value)) return [];
  switch (property.type) {
    case "select":
    case "multiSelect":
      return asIds(value);
    case "checkbox":
      return [value === true ? "true" : "false"];
    case "person":
    case "createdBy":
    case "updatedBy":
      return asIds(value).map((id) => `p:${id}`);
    case "date":
    case "createdTime":
    case "updatedTime": {
      const day = formatDate(value, false);
      return day ? [`d:${day}`] : [];
    }
    case "number":
      return [`n:${String(value)}`];
    default:
      return [`t:${String(value)}`];
  }
}

/** How many records of a list fall into each series. */
export function countSeries(
  rows: BaseRow[],
  property: BaseProperty,
  ctx: BaseContext,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const key of seriesKeys(property, cellValue(row, property, ctx))) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

/** The groups of a field that have records, in the field's own order. */
export function categoriesOf(
  rows: BaseRow[],
  property: BaseProperty,
  ctx: BaseContext,
  emptyLabel: string,
): Category[] {
  return groupRows(rows, property, ctx)
    .filter((group) => group.rows.length > 0)
    .map((group) => ({
      key: group.key,
      label: group.key === "" ? emptyLabel : group.label,
      color: group.color,
      userId:
        isPersonType(property.type) && group.key.startsWith("p:")
          ? group.key.slice(2)
          : undefined,
      rows: group.rows,
    }));
}

/** The series of a field: its options, or the values its records hold. */
export function seriesOf(
  property: BaseProperty,
  rows: BaseRow[],
  ctx: BaseContext,
  dark: boolean,
  t: TFunction,
): Series[] {
  if (property.type === "select" || property.type === "multiSelect") {
    const used = countSeries(rows, property, ctx);
    return getChoices(property.typeOptions)
      .filter((choice) => used.has(choice.id))
      .map((choice) => ({
        key: choice.id,
        label: choice.name,
        color: getChoiceSolid(choice.color, dark),
      }));
  }

  if (property.type === "checkbox") {
    return [
      { key: "true", label: t("Checked"), color: SERIES_COLORS[1] },
      { key: "false", label: t("Unchecked"), color: "#c9cdd4" },
    ];
  }

  const counts = countSeries(rows, property, ctx);
  const keys = [...counts.keys()]
    .sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
    )
    .slice(0, MAX_SERIES);

  return keys.map((key, index) => {
    const raw = key.slice(2);
    if (isPersonType(property.type)) {
      return {
        key,
        label: userLabel(findUser(ctx.users, raw)) || raw,
        color: userColor(raw),
        userId: raw,
      };
    }
    return {
      key,
      label: raw,
      color: SERIES_COLORS[index % SERIES_COLORS.length],
    };
  });
}

/** The top of an axis and the step between its ticks, for a largest value. */
export function niceAxis(max: number): { top: number; step: number } {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const step = steps.find((entry) => max / entry <= 5) ?? Math.ceil(max / 5);
  return { top: Math.max(step, Math.ceil(max / step) * step), step };
}

/** A colour between two `#rrggbb` colours: `amount` of `a`, the rest `b`. */
export function mixHex(a: string, b: string, amount: number): string {
  const parse = (hex: string) =>
    [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const from = parse(a);
  const to = parse(b);
  const channel = (index: number) =>
    Math.round(from[index] * amount + to[index] * (1 - amount));
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

export function makeWidgetId(): string {
  return `w${Math.random().toString(36).slice(2, 10)}`;
}

export const WIDGET_TYPES: DashboardWidgetType[] = [
  "stat",
  "countdown",
  "stackedBars",
  "heatmap",
  "sankey",
  "stackedColumns",
  "ranking",
  "funnel",
  "kanban",
];

export const WIDGET_LABELS: Record<DashboardWidgetType, string> = {
  stat: "Number",
  countdown: "Countdown",
  stackedBars: "Stacked bars",
  heatmap: "Heatmap",
  sankey: "Sankey",
  stackedColumns: "Stacked columns",
  ranking: "Ranking",
  funnel: "Funnel",
  kanban: "Kanban",
};

/** How many of the grid's four columns a widget takes by default. */
export const WIDGET_SPANS: Record<DashboardWidgetType, 1 | 2 | 4> = {
  stat: 1,
  countdown: 2,
  stackedBars: 2,
  heatmap: 2,
  sankey: 2,
  stackedColumns: 2,
  ranking: 1,
  funnel: 1,
  kanban: 4,
};

/** The widget types that split each group by a second field. */
export const WIDGET_USES_SERIES: DashboardWidgetType[] = [
  "stackedBars",
  "heatmap",
  "sankey",
  "stackedColumns",
];

/** A new widget of a type, bound to the fields that suit it. */
export function makeWidget(
  type: DashboardWidgetType,
  properties: BaseProperty[],
  t: TFunction,
  id = makeWidgetId(),
): DashboardWidget {
  const selects = properties.filter(
    (property) =>
      property.type === "select" || property.type === "multiSelect",
  );
  const status = selects[0];
  const second = selects[1] ?? selects[0];
  const person = properties.find((property) => property.type === "person");
  const date = properties.find((property) => property.type === "date");
  const name = (property: BaseProperty | undefined) => property?.name ?? "";
  const base = { id, type, span: WIDGET_SPANS[type] };

  switch (type) {
    case "stat":
      return { ...base, title: t("Total records"), mode: "count" };
    case "countdown":
      return { ...base, title: t("Countdown"), field: date?.id };
    case "stackedBars":
      return {
        ...base,
        title: t("By {{field}}", { field: name(person ?? status) }),
        field: (person ?? status)?.id,
        seriesField: status?.id,
      };
    case "heatmap":
      return {
        ...base,
        title: t("{{field}} × {{series}}", {
          field: name(status),
          series: name(second),
        }),
        field: status?.id,
        seriesField: second?.id,
      };
    case "sankey":
      return {
        ...base,
        title: t("{{field}} → {{series}}", {
          field: name(status),
          series: name(second),
        }),
        field: status?.id,
        seriesField: second?.id,
      };
    case "stackedColumns":
      return {
        ...base,
        title: t("By {{field}}", { field: name(second) }),
        field: second?.id,
        seriesField: status?.id,
      };
    case "ranking":
      return {
        ...base,
        title: t("{{field}} ranking", { field: name(person ?? status) }),
        field: (person ?? status)?.id,
      };
    case "funnel":
      return {
        ...base,
        title: t("{{field}} funnel", { field: name(status) }),
        field: status?.id,
      };
    case "kanban":
      return {
        ...base,
        title: t("{{field}} board", { field: name(status) }),
        field: status?.id,
      };
  }
}

/** The widgets a new dashboard starts with. */
export function defaultWidgets(
  properties: BaseProperty[],
  t: TFunction,
): DashboardWidget[] {
  const widgets = (
    [
      "stat",
      "stat",
      "countdown",
      "heatmap",
      "stackedBars",
      "stackedColumns",
      "ranking",
      "funnel",
      "kanban",
    ] as DashboardWidgetType[]
  ).map((type) => makeWidget(type, properties, t));
  // The second number is the one that counts what is overdue.
  widgets[1].mode = "overdue";
  widgets[1].title = t("Overdue records");
  return widgets;
}

/** The fields a new dashboard's quick filters filter by. */
export function defaultFilterFields(properties: BaseProperty[]): string[] {
  const status = properties.find((property) => property.type === "select");
  const person = properties.find((property) => property.type === "person");
  const date = properties.find((property) => property.type === "date");
  return [status, person, date]
    .filter((property): property is BaseProperty => !!property)
    .map((property) => property.id);
}

// ─────────────────────────── quick filters ───────────────────────────

export type DatePreset = "today" | "week" | "month" | "next7" | "overdue";

export const DATE_PRESETS: DatePreset[] = [
  "today",
  "week",
  "month",
  "next7",
  "overdue",
];

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  next7: "Next 7 days",
  overdue: "Overdue",
};

const DAY = 86_400_000;

/**
 * Whether a record passes a quick filter: one of the chosen options, people
 * or date ranges of a field. Nothing chosen passes everything.
 */
export function matchesQuickFilter(
  row: BaseRow,
  property: BaseProperty,
  chosen: string[],
  ctx: BaseContext,
  today: Date,
): boolean {
  if (!chosen.length) return true;
  const value = cellValue(row, property, ctx);

  if (isDateType(property.type)) {
    const day = formatDate(value, false);
    if (!day) return false;
    const [year, month, date] = day.split("-").map(Number);
    const time = new Date(year, month - 1, date).getTime();
    const start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    ).getTime();
    const weekStart = start - ((new Date(start).getDay() + 6) % 7) * DAY;
    const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    return chosen.some((preset) => {
      switch (preset) {
        case "today":
          return time === start;
        case "week":
          return time >= weekStart && time < weekStart + 7 * DAY;
        case "month":
          return day.slice(0, 7) === monthKey;
        case "next7":
          return time >= start && time < start + 7 * DAY;
        case "overdue":
          return time < start;
        default:
          return true;
      }
    });
  }

  return asIds(value).some((id) => chosen.includes(id));
}
