export type BasePropertyType =
  | "text"
  | "longText"
  | "number"
  | "checkbox"
  | "select"
  | "multiSelect"
  | "date"
  | "url"
  | "email"
  | "person"
  | "relation"
  | "formula"
  | "createdTime"
  | "updatedTime"
  | "createdBy"
  | "updatedBy";

export type BaseViewType =
  | "table"
  | "kanban"
  | "gallery"
  | "calendar"
  | "gantt"
  | "form"
  | "dashboard";

export interface BaseChoice {
  id: string;
  name: string;
  color: string;
}

/** A person a record names, as much as a record may show of them. */
export interface BaseUser {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}

/** The records a relation field can point at, with their titles. */
export interface RelationInfo {
  baseId: string;
  baseTitle: string;
  rows: Array<{ id: string; title: string }>;
}

export interface BaseProperty {
  id: string;
  pageId: string;
  name: string;
  type: BasePropertyType;
  position: string;
  typeOptions: Record<string, any> | null;
  isPrimary: boolean;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface BaseRow {
  id: string;
  pageId: string;
  cells: Record<string, any>;
  position: string;
  creatorId: string | null;
  lastUpdatedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RowHeight = "short" | "medium" | "tall" | "extraTall";

export interface FieldViewConfig {
  width?: number;
  hidden?: boolean;
}

export type FilterOperator =
  | "isEmpty"
  | "isNotEmpty"
  | "contains"
  | "doesNotContain"
  | "is"
  | "isNot"
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "isChecked"
  | "isUnchecked"
  | "isAnyOf"
  | "isNoneOf"
  | "dateIs"
  | "dateBefore"
  | "dateAfter"
  | "dateOnOrBefore"
  | "dateOnOrAfter";

export interface FilterRule {
  id: string;
  propertyId: string;
  operator: FilterOperator;
  value?: unknown;
}

/** A rule that paints the cells of its field that match it. */
export interface ColorRule extends FilterRule {
  /** The colour behind the cell, as the name of a choice colour. */
  bg?: string;
  /** The colour of the cell's text, as the name of a choice colour. */
  text?: string;
}

export interface SortRule {
  id: string;
  propertyId: string;
  desc: boolean;
}

export type StatisticKind =
  | "count"
  | "filled"
  | "empty"
  | "unique"
  | "sum"
  | "avg"
  | "min"
  | "max";

export type GanttScale = "day" | "week" | "month";

export interface KanbanConfig {
  /** The field whose values are the columns. */
  groupBy?: string;
  /** The fields shown on a card, besides the primary one. */
  cardFields?: string[];
}

export interface GanttConfig {
  startField?: string;
  endField?: string;
  /** A select field whose option colour paints the bars. */
  colorField?: string;
  scale?: GanttScale;
  /** A relation field of this base holding each record's predecessors. */
  dependencyField?: string;
  /** Moving a record moves the records that depend on it. */
  autoSchedule?: boolean;
}

export type GallerySize = "small" | "medium" | "large";

export interface GalleryConfig {
  /** The fields shown on a card, besides the primary one. */
  cardFields?: string[];
  size?: GallerySize;
}

export interface CalendarConfig {
  /** The date field that places a record on a day. */
  dateField?: string;
  /** A second date field: the record spans from the first to this one. */
  endField?: string;
}

export interface FormFieldConfig {
  visible?: boolean;
  required?: boolean;
}

export interface FormConfig {
  title?: string;
  description?: string;
  submitText?: string;
  successMessage?: string;
  fields?: Record<string, FormFieldConfig>;
}

export interface TableConfig {
  /** The field the records are grouped by. */
  groupBy?: string;
  /** The keys of the groups that are folded away. */
  collapsed?: string[];
}

export type DashboardWidgetType =
  | "stat"
  | "countdown"
  | "stackedBars"
  | "heatmap"
  | "sankey"
  | "stackedColumns"
  | "ranking"
  | "funnel"
  | "kanban";

/** One card of a dashboard. */
export interface DashboardWidget {
  id: string;
  type: DashboardWidgetType;
  title: string;
  /** The field the widget groups its records by. */
  field?: string;
  /** The field that splits each group. */
  seriesField?: string;
  /** For a stat: all the records, or those whose date has passed. */
  mode?: "count" | "overdue";
  /** How many of the grid's four columns the widget takes. */
  span?: 1 | 2 | 4;
}

export type DashboardTheme = "peach" | "gray" | "blue" | "green" | "plain";

export interface DashboardConfig {
  widgets?: DashboardWidget[];
  /** The fields the quick filters at the top filter by. */
  filterFields?: string[];
  theme?: DashboardTheme;
}

export interface BaseViewConfig {
  fields?: Record<string, FieldViewConfig>;
  rowHeight?: RowHeight;
  filters?: FilterRule[];
  filterConjunction?: "and" | "or";
  sorts?: SortRule[];
  colorRules?: ColorRule[];
  statistics?: Record<string, StatisticKind>;
  kanban?: KanbanConfig;
  gantt?: GanttConfig;
  gallery?: GalleryConfig;
  calendar?: CalendarConfig;
  form?: FormConfig;
  table?: TableConfig;
  dashboard?: DashboardConfig;
  [key: string]: unknown;
}

export interface BaseView {
  id: string;
  pageId: string;
  name: string;
  type: BaseViewType;
  position: string;
  config: BaseViewConfig;
  createdAt: string;
  updatedAt: string;
}

export interface BaseInfo {
  page: {
    id: string;
    slugId: string;
    title: string | null;
    icon: string | null;
    spaceId: string;
    parentPageId: string | null;
  };
  properties: BaseProperty[];
  rows: BaseRow[];
  views: BaseView[];
  /** The people the records name. */
  users: BaseUser[];
  /** For each relation field, the records it can point at. */
  relations: Record<string, RelationInfo>;
  permissions: {
    canEdit: boolean;
    hasRestriction: boolean;
  };
}

/** A base the user may open, to point a relation field at. */
export interface BaseSummary {
  id: string;
  title: string;
  slugId: string;
  spaceId: string;
}

/** A form view's public link. */
export interface BaseShare {
  id: string;
  key: string;
  viewId: string;
  pageId: string;
  access: string;
}

/** A shared form as a visitor sees it. */
export interface PublicForm {
  title: string;
  description: string;
  submitText: string;
  successMessage: string;
  baseTitle: string;
  fields: Array<{
    id: string;
    name: string;
    type: BasePropertyType;
    typeOptions: Record<string, any> | null;
    required: boolean;
  }>;
}

export interface CellPatch {
  rowId: string;
  cells: Record<string, unknown>;
}
