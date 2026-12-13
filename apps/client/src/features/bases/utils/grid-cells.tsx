import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconPlus } from "@tabler/icons-react";
import clsx from "clsx";
import {
  GridCellKind,
  type CustomCell,
  type CustomRenderer,
  type DrawArgs,
  type EditableGridCell,
  type GridCell,
  type GridColumnIcon,
  type NumberCell,
  type ProvideEditorCallbackResult,
  type ProvideEditorComponent,
  type Rectangle,
  type SelectionRange,
  type TextCell,
  type Theme,
  type UriCell,
} from "@glideapps/glide-data-grid";
import type {
  BaseChoice,
  BaseProperty,
  BaseUser,
  RelationInfo,
} from "@/features/bases/types";
import {
  getChoicePalette,
  getChoiceSolid,
  getChoiceSolidText,
  getChoices,
} from "@/features/bases/utils/colors";
import {
  formulaDisplay,
  userColor,
  userInitials,
  userLabel,
  type FormulaResult,
} from "@/features/bases/utils/cells";
import {
  formatDate,
  formatNumber,
  parseCheckbox,
  parseDate,
  parseNumber,
  splitChoiceNames,
  toDateInputValue,
} from "@/features/bases/utils/format";
import classes from "@/features/bases/styles/grid-editors.module.css";

/** The column header icons: 24px line icons, drawn in the header's colour. */
const HEADER_ICON_BODIES: Record<BaseProperty["type"], string> = {
  text: '<path d="M7 19l5-14 5 14M9 14.5h6"/>',
  longText: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  number: '<path d="M9 4v16M15 4v16M5 9h14M5 15h14"/>',
  checkbox: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
  select:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="FG" stroke="none"/>',
  multiSelect:
    '<rect x="8" y="4" width="12" height="12" rx="2"/><path d="M4 8v10a2 2 0 0 0 2 2h10"/>',
  date: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  url: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
  relation:
    '<rect x="3" y="8" width="8" height="8" rx="2"/><rect x="13" y="8" width="8" height="8" rx="2"/><path d="M11 12h2"/>',
  formula: '<path d="M18 4H6l6 8-6 8h12"/>',
  createdTime: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  updatedTime:
    '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>',
  createdBy:
    '<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 14 0"/><path d="M19 8v6M16 11h6"/>',
  updatedBy:
    '<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 11-5.7"/><path d="M15 20l4-4 2 2-4 4h-2z"/>',
};

function headerIcon(body: string) {
  return ({ fgColor }: { fgColor: string; bgColor: string }) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${fgColor}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body
      .split("FG")
      .join(fgColor)}</svg>`;
}

/** The icons to hand the grid, by the names FIELD_ICONS uses. */
export const HEADER_ICONS: Record<
  string,
  (props: { fgColor: string; bgColor: string }) => string
> = Object.fromEntries(
  Object.entries(HEADER_ICON_BODIES).map(([type, body]) => [
    `base-${type}`,
    headerIcon(body),
  ]),
);

export const FIELD_ICONS: Record<BaseProperty["type"], GridColumnIcon> = {
  text: "base-text" as GridColumnIcon,
  longText: "base-longText" as GridColumnIcon,
  number: "base-number" as GridColumnIcon,
  checkbox: "base-checkbox" as GridColumnIcon,
  select: "base-select" as GridColumnIcon,
  multiSelect: "base-multiSelect" as GridColumnIcon,
  date: "base-date" as GridColumnIcon,
  url: "base-url" as GridColumnIcon,
  email: "base-email" as GridColumnIcon,
  person: "base-person" as GridColumnIcon,
  relation: "base-relation" as GridColumnIcon,
  formula: "base-formula" as GridColumnIcon,
  createdTime: "base-createdTime" as GridColumnIcon,
  updatedTime: "base-updatedTime" as GridColumnIcon,
  createdBy: "base-createdBy" as GridColumnIcon,
  updatedBy: "base-updatedBy" as GridColumnIcon,
};

export interface CellOptions {
  editable: boolean;
  dark: boolean;
  /** The people a person field can name. */
  users?: BaseUser[];
  /** For each relation field, the records it can point at. */
  relations?: Record<string, RelationInfo>;
  /** A formula field's result, which is shown instead of the value. */
  formula?: FormulaResult;
}

export interface PersonCellData {
  kind: "person";
  propertyId: string;
  value: string[];
  /** The people that can be picked. */
  candidates: BaseUser[];
  multiple: boolean;
  dark: boolean;
}

export type PersonCell = CustomCell<PersonCellData>;

export interface RelationCellData {
  kind: "relation";
  propertyId: string;
  value: string[];
  /** The records that can be picked, with their titles. */
  rows: Array<{ id: string; title: string }>;
  baseTitle: string;
  multiple: boolean;
  dark: boolean;
}

export type RelationCell = CustomCell<RelationCellData>;

export interface GroupHeaderCellData {
  kind: "groupHeader";
  label: string;
  count: number;
  /** The count as it is written, e.g. "5 条记录". */
  countLabel?: string;
  color?: string;
  collapsed: boolean;
  dark: boolean;
  /** The first column: where the group's name is drawn. */
  first: boolean;
  /** The width of the first column, where the count is aligned to the right. */
  firstWidth?: number;
}

export type GroupHeaderCell = CustomCell<GroupHeaderCellData>;

export interface SelectCellData {
  kind: "select" | "multiSelect";
  propertyId: string;
  value: string[];
  choices: BaseChoice[];
  dark: boolean;
}

export type SelectCell = CustomCell<SelectCellData>;

export interface DateCellData {
  kind: "date";
  propertyId: string;
  value: string;
  includeTime: boolean;
}

export type DateCell = CustomCell<DateCellData>;

export interface CheckboxCellData {
  kind: "checkbox";
  propertyId: string;
  value: boolean;
  dark: boolean;
}

export type CheckboxCell = CustomCell<CheckboxCellData>;

const EMPTY_TEXT_CELL: GridCell = {
  kind: GridCellKind.Text,
  data: "",
  displayData: "",
  allowOverlay: false,
  readonly: true,
};

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asIdList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === "string");
  }
  return typeof value === "string" && value ? [value] : [];
}

/** A cell that shows a value the user cannot type. */
function readOnlyText(
  text: string,
  extra: Partial<TextCell> = {},
): GridCell {
  return {
    kind: GridCellKind.Text,
    data: text,
    displayData: text,
    allowOverlay: false,
    readonly: true,
    ...extra,
  };
}

export function toGridCell(
  property: BaseProperty,
  value: unknown,
  opts: CellOptions,
): GridCell {
  const readonly = !opts.editable;

  switch (property.type) {
    case "number": {
      const num = typeof value === "number" ? value : undefined;
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData:
          num === undefined ? "" : formatNumber(num, property.typeOptions),
        allowOverlay: true,
        readonly,
        contentAlign: "right",
      };
    }
    case "checkbox": {
      const cell: CheckboxCell = {
        kind: GridCellKind.Custom,
        data: {
          kind: "checkbox",
          propertyId: property.id,
          value: value === true,
          dark: opts.dark,
        },
        copyData: value === true ? "true" : "",
        allowOverlay: false,
        readonly,
      };
      return cell;
    }
    case "url": {
      const text = asText(value);
      return {
        kind: GridCellKind.Uri,
        data: text,
        displayData: text,
        allowOverlay: true,
        readonly,
        activationBehaviorOverride: "double-click",
      };
    }
    case "email": {
      const text = asText(value);
      return {
        kind: GridCellKind.Uri,
        data: text,
        displayData: text,
        allowOverlay: true,
        readonly,
        activationBehaviorOverride: "double-click",
        onClickUri: (args) => {
          args.preventDefault();
          if (text) window.location.href = `mailto:${text}`;
        },
      };
    }
    case "select":
    case "multiSelect": {
      const choices = getChoices(property.typeOptions);
      const raw = Array.isArray(value) ? value : value ? [value] : [];
      const ids = raw.filter(
        (id): id is string =>
          typeof id === "string" && choices.some((choice) => choice.id === id),
      );
      const names = ids.map(
        (id) => choices.find((choice) => choice.id === id)!.name,
      );
      const cell: SelectCell = {
        kind: GridCellKind.Custom,
        data: {
          kind: property.type,
          propertyId: property.id,
          value: ids,
          choices,
          dark: opts.dark,
        },
        copyData: names.join(", "),
        allowOverlay: !readonly,
        readonly,
      };
      return cell;
    }
    case "date": {
      const includeTime = property.typeOptions?.includeTime === true;
      const text = asText(value);
      const cell: DateCell = {
        kind: GridCellKind.Custom,
        data: {
          kind: "date",
          propertyId: property.id,
          value: text,
          includeTime,
        },
        copyData: formatDate(text, includeTime),
        allowOverlay: !readonly,
        readonly,
      };
      return cell;
    }
    case "person":
    case "createdBy":
    case "updatedBy": {
      const editableField = property.type === "person";
      const ids = asIdList(value);
      const candidates = opts.users ?? [];
      const cell: PersonCell = {
        kind: GridCellKind.Custom,
        data: {
          kind: "person",
          propertyId: property.id,
          value: ids,
          candidates,
          multiple:
            editableField && property.typeOptions?.multiple === true,
          dark: opts.dark,
        },
        copyData: ids
          .map((id) => userLabel(candidates.find((user) => user.id === id)))
          .filter(Boolean)
          .join(", "),
        allowOverlay: editableField && !readonly,
        readonly: !editableField || readonly,
      };
      return cell;
    }
    case "relation": {
      const info = opts.relations?.[property.id];
      const ids = asIdList(value);
      const rows = info?.rows ?? [];
      const cell: RelationCell = {
        kind: GridCellKind.Custom,
        data: {
          kind: "relation",
          propertyId: property.id,
          value: ids,
          rows,
          baseTitle: info?.baseTitle ?? "",
          multiple: property.typeOptions?.multiple !== false,
          dark: opts.dark,
        },
        copyData: ids
          .map((id) => rows.find((row) => row.id === id)?.title)
          .filter(Boolean)
          .join(", "),
        allowOverlay: !readonly,
        readonly,
      };
      return cell;
    }
    case "formula": {
      const shown = formulaDisplay(
        property,
        opts.formula ?? { value: null, error: null },
      );
      return readOnlyText(shown.text, {
        contentAlign: shown.kind === "number" ? "right" : undefined,
        style: shown.kind === "error" ? "faded" : undefined,
        themeOverride:
          shown.kind === "error"
            ? { textDark: opts.dark ? "#f87171" : "#dc2626" }
            : undefined,
      });
    }
    case "createdTime":
    case "updatedTime": {
      const text = formatDate(
        value,
        property.typeOptions?.includeTime === true,
      );
      return readOnlyText(text);
    }
    default: {
      const text = asText(value);
      return {
        kind: GridCellKind.Text,
        data: text,
        displayData: text,
        allowOverlay: true,
        readonly,
        allowWrapping: property.type === "longText",
      };
    }
  }
}

/** The value to store after the user edited a cell in the grid. */
export function editedValue(
  property: BaseProperty,
  cell: EditableGridCell,
): unknown {
  switch (cell.kind) {
    case GridCellKind.Number:
      return cell.data ?? null;
    case GridCellKind.Boolean:
      return cell.data === true;
    case GridCellKind.Custom: {
      const data = cell.data as
        | SelectCellData
        | DateCellData
        | CheckboxCellData
        | PersonCellData
        | RelationCellData;
      if (data.kind === "date") return data.value || null;
      if (data.kind === "checkbox") return data.value;
      if (data.kind === "person" || data.kind === "relation") {
        return data.multiple ? data.value : (data.value[0] ?? null);
      }
      return data.kind === "select" ? (data.value[0] ?? null) : data.value;
    }
    default:
      return (cell as { data?: unknown }).data || null;
  }
}

export interface ParsedValue {
  value: unknown;
  /** Option names that do not exist yet on a select field. */
  missingChoices: string[];
}

/** What typed or pasted text means for a field. */
export function parseTextValue(
  property: BaseProperty,
  text: string,
  ctx?: { users?: BaseUser[]; relations?: Record<string, RelationInfo> },
): ParsedValue {
  const trimmed = text.trim();
  const wanted = trimmed.toLowerCase();
  const none: ParsedValue = { value: null, missingChoices: [] };

  switch (property.type) {
    case "number":
      return { value: parseNumber(trimmed), missingChoices: [] };
    case "checkbox":
      return { value: parseCheckbox(trimmed), missingChoices: [] };
    case "date":
      return { value: parseDate(trimmed), missingChoices: [] };
    case "select":
    case "multiSelect": {
      const choices = getChoices(property.typeOptions);
      const names =
        property.type === "select"
          ? trimmed
            ? [trimmed]
            : []
          : splitChoiceNames(trimmed);
      const ids: string[] = [];
      const missing: string[] = [];
      for (const name of names) {
        const found = choices.find(
          (choice) => choice.name.toLowerCase() === name.toLowerCase(),
        );
        if (found) ids.push(found.id);
        else missing.push(name);
      }
      return {
        value: property.type === "select" ? (ids[0] ?? null) : ids,
        missingChoices: missing,
      };
    }
    case "person": {
      const user = (ctx?.users ?? []).find(
        (entry) =>
          (entry.name ?? "").toLowerCase() === wanted ||
          (entry.email ?? "").toLowerCase() === wanted,
      );
      return user ? { value: [user.id], missingChoices: [] } : none;
    }
    case "relation": {
      const row = (ctx?.relations?.[property.id]?.rows ?? []).find(
        (entry) => entry.title.toLowerCase() === wanted,
      );
      return row ? { value: [row.id], missingChoices: [] } : none;
    }
    case "formula":
    case "createdTime":
    case "updatedTime":
    case "createdBy":
    case "updatedBy":
      // The value of these is not typed.
      return none;
    default:
      return { value: trimmed, missingChoices: [] };
  }
}

// ───────────────────────────── drawing ─────────────────────────────

// The option pills: 22px high capsules with a 13px label and 12px of padding
// on each side, centred in a 32px row, further rows 28px apart.
const PILL_HEIGHT = 22;
const PILL_RADIUS = PILL_HEIGHT / 2;
const PILL_PAD_X = 12;
const PILL_GAP = 8;
const PILL_TOP = 4;
const PILL_LINE = PILL_HEIGHT + 6;
const PILL_FONT_SIZE = 13;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function clipToCell(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; width: number; height: number },
) {
  ctx.beginPath();
  ctx.rect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2);
  ctx.clip();
}

/** The text as it fits, with an ellipsis when the pill is too narrow. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

interface Chip {
  label: string;
  bg: string;
  text: string;
}

/** Chips in a cell, in rows; the ones that do not fit become a "+n". */
function drawChips(
  args: { ctx: CanvasRenderingContext2D; rect: Rectangle; theme: Theme },
  chips: Chip[],
) {
  const { ctx, rect, theme } = args;
  if (!chips.length || rect.height < PILL_TOP + PILL_HEIGHT - 4) return;

  const startX = rect.x + theme.cellHorizontalPadding;
  const maxRight = rect.x + rect.width - theme.cellHorizontalPadding;
  const rows = Math.max(
    1,
    Math.floor((rect.height - PILL_TOP - PILL_HEIGHT) / PILL_LINE) + 1,
  );

  ctx.save();
  clipToCell(ctx, rect);
  ctx.font = `${PILL_FONT_SIZE}px ${theme.fontFamily}`;
  ctx.textBaseline = "middle";
  let row = 0;
  let x = startX;
  let y = rect.y + PILL_TOP;

  for (let i = 0; i < chips.length; i += 1) {
    const chip = chips[i];
    const width = Math.min(
      Math.ceil(ctx.measureText(chip.label).width + PILL_PAD_X * 2),
      maxRight - startX,
    );
    if (x !== startX && x + width > maxRight) {
      if (row + 1 < rows) {
        row += 1;
        x = startX;
        y += PILL_LINE;
      } else {
        const label = `+${chips.length - i}`;
        if (x + ctx.measureText(label).width + 12 <= maxRight) {
          ctx.fillStyle = theme.textLight;
          ctx.fillText(label, x + 6, y + PILL_HEIGHT / 2 + 0.5);
        }
        break;
      }
    }
    ctx.fillStyle = chip.bg;
    roundRect(ctx, x, y, width, PILL_HEIGHT, PILL_RADIUS);
    ctx.fill();
    ctx.fillStyle = chip.text;
    ctx.fillText(
      fitText(ctx, chip.label, width - PILL_PAD_X * 2),
      x + PILL_PAD_X,
      y + PILL_HEIGHT / 2 + 0.5,
    );
    x += width + PILL_GAP;
  }
  ctx.restore();
}

function drawPills(args: DrawArgs<SelectCell>, cell: SelectCell) {
  const { value, choices, dark } = cell.data;
  const selected = value
    .map((id) => choices.find((choice) => choice.id === id))
    .filter((choice): choice is BaseChoice => !!choice);
  drawChips(
    args,
    selected.map((choice) => {
      const palette = getChoicePalette(choice.color, dark);
      return { label: choice.name, bg: palette.bg, text: palette.text };
    }),
  );
}

function drawRelation(args: DrawArgs<RelationCell>, cell: RelationCell) {
  const { value, rows, dark } = cell.data;
  const titles = value
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is { id: string; title: string } => !!row)
    .map((row) => row.title || "…");
  drawChips(
    args,
    titles.map((label) => ({
      label,
      bg: dark ? "rgb(39 40 42)" : "rgb(241 243 245)",
      text: dark ? "rgb(212 212 216)" : "rgb(63 63 70)",
    })),
  );
}

// A person: a coloured circle with their initials, then their name.
const AVATAR_SIZE = 20;
const PERSON_GAP = 6;

function drawPeople(args: DrawArgs<PersonCell>, cell: PersonCell) {
  const { ctx, rect, theme } = args;
  const { value, candidates } = cell.data;
  const people = value
    .map((id) => candidates.find((user) => user.id === id))
    .filter((user): user is BaseUser => !!user);
  if (!people.length || rect.height < PILL_TOP + PILL_HEIGHT - 4) return;

  const startX = rect.x + theme.cellHorizontalPadding;
  const maxRight = rect.x + rect.width - theme.cellHorizontalPadding;
  const rows = Math.max(
    1,
    Math.floor((rect.height - PILL_TOP - PILL_HEIGHT) / PILL_LINE) + 1,
  );

  ctx.save();
  clipToCell(ctx, rect);
  ctx.textBaseline = "middle";
  let row = 0;
  let x = startX;
  let y = rect.y + PILL_TOP;

  for (let i = 0; i < people.length; i += 1) {
    const person = people[i];
    const label = userLabel(person) || "—";
    ctx.font = theme.baseFontFull;
    const textWidth = Math.ceil(ctx.measureText(label).width);
    const width = Math.min(
      AVATAR_SIZE + PERSON_GAP + textWidth,
      maxRight - startX,
    );
    if (x !== startX && x + width > maxRight) {
      if (row + 1 < rows) {
        row += 1;
        x = startX;
        y += PILL_LINE;
      } else {
        ctx.font = theme.baseFontFull;
        const more = `+${people.length - i}`;
        if (x + ctx.measureText(more).width + 12 <= maxRight) {
          ctx.fillStyle = theme.textLight;
          ctx.fillText(more, x + 6, y + PILL_HEIGHT / 2 + 0.5);
        }
        break;
      }
    }
    const centreY = y + PILL_HEIGHT / 2;

    ctx.fillStyle = userColor(person.id);
    ctx.beginPath();
    ctx.arc(
      x + AVATAR_SIZE / 2,
      centreY,
      AVATAR_SIZE / 2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = "rgb(255 255 255)";
    ctx.font = `500 10px ${theme.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText(userInitials(label), x + AVATAR_SIZE / 2, centreY + 0.5);
    ctx.textAlign = "left";
    ctx.font = theme.baseFontFull;
    ctx.fillStyle = theme.textDark;
    ctx.fillText(
      fitText(ctx, label, width - AVATAR_SIZE - PERSON_GAP),
      x + AVATAR_SIZE + PERSON_GAP,
      centreY + 1,
    );
    x += width + PILL_GAP + 4;
  }
  ctx.restore();
}

function drawDate(args: DrawArgs<DateCell>, cell: DateCell) {
  const { ctx, rect, theme } = args;
  const text = formatDate(cell.data.value, cell.data.includeTime);
  if (!text) return;
  ctx.save();
  clipToCell(ctx, rect);
  ctx.font = theme.baseFontFull;
  ctx.fillStyle = theme.textDark;
  ctx.textBaseline = "middle";
  ctx.fillText(text, rect.x + theme.cellHorizontalPadding, rect.y + rect.height / 2 + 1);
  ctx.restore();
}

export const selectRenderer: CustomRenderer<SelectCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is SelectCell =>
    cell.kind === GridCellKind.Custom &&
    ((cell.data as { kind?: string } | undefined)?.kind === "select" ||
      (cell.data as { kind?: string } | undefined)?.kind === "multiSelect"),
  draw: drawPills,
  onPaste: (val, data) => {
    const names =
      data.kind === "select"
        ? val.trim()
          ? [val.trim()]
          : []
        : splitChoiceNames(val);
    const ids = names
      .map(
        (name) =>
          data.choices.find(
            (choice) => choice.name.toLowerCase() === name.toLowerCase(),
          )?.id,
      )
      .filter((id): id is string => !!id);
    return { ...data, value: ids };
  },
};

export const dateRenderer: CustomRenderer<DateCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is DateCell =>
    cell.kind === GridCellKind.Custom &&
    (cell.data as { kind?: string } | undefined)?.kind === "date",
  draw: drawDate,
};

// The checkbox: a 16px square with a 4px radius, outlined while it is empty
// and filled with a tick once it is checked.
const CHECKBOX_SIZE = 16;
const CHECKBOX_RADIUS = 4;

function drawCheckboxCell(args: DrawArgs<CheckboxCell>, cell: CheckboxCell) {
  const { ctx, rect, theme, hoverX, hoverY } = args;
  const x = Math.floor(rect.x + (rect.width - CHECKBOX_SIZE) / 2);
  const y = Math.floor(rect.y + (rect.height - CHECKBOX_SIZE) / 2);
  const hovered =
    hoverX !== undefined &&
    hoverY !== undefined &&
    hoverX >= 0 &&
    hoverY >= 0 &&
    hoverX <= rect.width &&
    hoverY <= rect.height;

  ctx.save();
  roundRect(
    ctx,
    x + 0.5,
    y + 0.5,
    CHECKBOX_SIZE - 1,
    CHECKBOX_SIZE - 1,
    CHECKBOX_RADIUS,
  );
  if (cell.data.value) {
    ctx.fillStyle = cell.data.dark ? "#d7dbdf" : "#18181b";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 4.5, y + 8.5);
    ctx.lineTo(x + 7, y + 11);
    ctx.lineTo(x + 11.5, y + 5.5);
    ctx.strokeStyle = theme.bgCell;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  } else {
    ctx.strokeStyle = cell.data.dark
      ? hovered
        ? "#a1a1aa"
        : "#52525b"
      : hovered
        ? "#71717a"
        : "#d4d4d8";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export const checkboxRenderer: CustomRenderer<CheckboxCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is CheckboxCell =>
    cell.kind === GridCellKind.Custom &&
    (cell.data as { kind?: string } | undefined)?.kind === "checkbox",
  needsHover: true,
  draw: drawCheckboxCell,
  // A click on the cell toggles it; the returned cell is the edit.
  onClick: ({ cell }) =>
    cell.readonly === true
      ? undefined
      : { ...cell, data: { ...cell.data, value: !cell.data.value } },
};

export const personRenderer: CustomRenderer<PersonCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is PersonCell =>
    cell.kind === GridCellKind.Custom &&
    (cell.data as { kind?: string } | undefined)?.kind === "person",
  draw: drawPeople,
};

export const relationRenderer: CustomRenderer<RelationCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is RelationCell =>
    cell.kind === GridCellKind.Custom &&
    (cell.data as { kind?: string } | undefined)?.kind === "relation",
  draw: drawRelation,
};

// The header of a group of records: a chevron, the group's name on a capsule
// of its colour and how many records it holds. The cell spans the row, so
// the name has the width of the table; only the first column draws it.
function drawGroupHeader(args: DrawArgs<GroupHeaderCell>, cell: GroupHeaderCell) {
  const { ctx, rect, theme } = args;
  const { label, count, countLabel, color, collapsed, dark, first, firstWidth } =
    cell.data;
  if (!first) return;

  const middle = rect.y + rect.height / 2;
  const x = rect.x + 10;
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = theme.textMedium;
  ctx.beginPath();
  if (collapsed) {
    ctx.moveTo(x, middle - 4);
    ctx.lineTo(x + 5, middle);
    ctx.lineTo(x, middle + 4);
  } else {
    ctx.moveTo(x - 4, middle - 2);
    ctx.lineTo(x, middle + 3);
    ctx.lineTo(x + 4, middle - 2);
  }
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.font = `500 13px ${theme.fontFamily}`;
  let textX = x + 14;
  if (color) {
    const width = Math.ceil(ctx.measureText(label).width) + PILL_PAD_X * 2;
    ctx.fillStyle = getChoiceSolid(color, dark);
    roundRect(ctx, textX, middle - PILL_HEIGHT / 2, width, PILL_HEIGHT, PILL_RADIUS);
    ctx.fill();
    ctx.fillStyle = getChoiceSolidText(color, dark);
    ctx.fillText(label, textX + PILL_PAD_X, middle + 0.5);
    textX += width + 8;
  } else {
    ctx.fillStyle = theme.textDark;
    ctx.fillText(label, textX, middle + 0.5);
    textX += Math.ceil(ctx.measureText(label).width) + 8;
  }
  // The count sits at the right edge of the first column. A column too narrow
  // for that takes it after the name, as the bare number when even that does
  // not fit.
  ctx.font = theme.baseFontFull;
  ctx.fillStyle = theme.textMedium;
  const countText = countLabel ?? String(count);
  const countWidth = Math.ceil(ctx.measureText(countText).width);
  const edge = rect.x + firstWidth - 12 - countWidth;
  if (firstWidth && edge >= textX + 8) {
    ctx.fillText(countText, edge, middle + 0.5);
  } else if (!firstWidth || textX + countWidth <= rect.x + firstWidth - 8) {
    ctx.fillText(countText, textX, middle + 0.5);
  } else {
    ctx.fillText(String(count), textX, middle + 0.5);
  }
  ctx.restore();
}

export const groupHeaderRenderer: CustomRenderer<GroupHeaderCell> = {
  kind: GridCellKind.Custom,
  isMatch: (cell): cell is GroupHeaderCell =>
    cell.kind === GridCellKind.Custom &&
    (cell.data as { kind?: string } | undefined)?.kind === "groupHeader",
  draw: drawGroupHeader,
};

/**
 * The cell of a group's header row. Every column of the row gets the same
 * cell, each spanning the whole row, which is how the grid draws one cell
 * across the frozen and the scrolling columns.
 *
 * The span counts the fields of the view, from the first to the last; the
 * grid adds its row-marker column itself.
 */
export function groupHeaderCell(
  data: Omit<GroupHeaderCellData, "kind">,
  lastColumn: number,
): GridCell {
  const cell: GroupHeaderCell = {
    kind: GridCellKind.Custom,
    data: { kind: "groupHeader", ...data },
    allowOverlay: false,
    readonly: true,
    copyData: "",
    span: [0, lastColumn],
  };
  return cell;
}

export const baseRenderers = [
  selectRenderer,
  dateRenderer,
  checkboxRenderer,
  personRenderer,
  relationRenderer,
  groupHeaderRenderer,
];

// ───────────────────────── in-place editors ─────────────────────────

// The height of a line of wrapped text in an in-place editor, and the
// padding that puts its first line where the canvas draws it.
const WRAPPED_LINE_HEIGHT = 17;
const WRAPPED_TOP = 3;

/**
 * The grid opens its editor in an overlay that is as wide as the text needs
 * and has a border and a shadow: a second input box next to the cell. The
 * editors below take that frame away, and the grid is told not to grow the
 * overlay (IN_PLACE_BLOOM), so that the editor is the cell itself.
 */
export const IN_PLACE_BLOOM: readonly [number, number] = [0, 0];

const inPlaceOverlayStyle: CSSProperties = {
  maxWidth: "none",
  maxHeight: "none",
  padding: 0,
  borderRadius: 0,
  boxShadow: "none",
  background: "transparent",
};

/**
 * The frame of a dropdown editor (a select or a date): the rounded panel,
 * hairline and soft shadow the app gives its popovers, in place of the
 * grid's black ring.
 */
export function dropdownOverlayStyle(dark: boolean): CSSProperties {
  return {
    borderRadius: 8,
    boxShadow: `0 0 0 1px var(--gdg-border-color), 0 4px 12px rgba(0, 0, 0, ${dark ? 0.45 : 0.1})`,
  };
}

/** The editor to hand the grid for a cell that is edited in place. */
export function inPlaceEditor(
  editor: ProvideEditorComponent<GridCell>,
): ProvideEditorCallbackResult<GridCell> {
  return {
    editor,
    disablePadding: true,
    disableStyling: true,
    styleOverride: inPlaceOverlayStyle,
  };
}

/** The cell's box; the bounds the grid gives include its right and bottom border. */
function cellBox(target: Rectangle) {
  return { width: target.width - 1, height: target.height - 1 };
}

/** Puts the caret where the grid wants it when the editor opens. */
function useEditorCaret(
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  length: number,
  isHighlighted: boolean,
  validatedSelection: SelectionRange | undefined,
) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.focus();
    // Typing replaces the content; Enter or a double click keeps it.
    element.setSelectionRange(isHighlighted ? 0 : length, length);
    // A text wider or taller than the cell is shown from its start, as the
    // cell shows it, not from the caret.
    element.scrollLeft = 0;
    element.scrollTop = 0;
    // Only when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || validatedSelection === undefined) return;
    const range =
      typeof validatedSelection === "number"
        ? [validatedSelection, element.value.length]
        : validatedSelection;
    element.setSelectionRange(range[0], range[1]);
  }, [ref, validatedSelection]);
}

type EditorProps = Parameters<ProvideEditorComponent<GridCell>>[0];

/**
 * A text or link cell edited where it is. A long text field wraps and
 * scrolls inside the cell, as its cell does; every other text is a single
 * line that scrolls sideways.
 */
export function TextCellEditor(props: EditorProps) {
  const { value } = props;
  if (value.kind !== GridCellKind.Text && value.kind !== GridCellKind.Uri) {
    return null;
  }
  return <InPlaceText {...props} value={value} />;
}

function InPlaceText({
  value,
  onChange,
  isHighlighted,
  validatedSelection,
  target,
}: EditorProps & { value: TextCell | UriCell }) {
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const text = value.data ?? "";
  useEditorCaret(ref, text.length, isHighlighted, validatedSelection);

  const onInput = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => onChange({ ...value, data: event.currentTarget.value });

  const box = cellBox(target);

  // A wrapped text that fits is centred in its cell; one that does not is
  // drawn from the top, and so is the editor.
  const [top, setTop] = useState(() =>
    box.height <= 40 ? (box.height - WRAPPED_LINE_HEIGHT) / 2 : 6,
  );
  useLayoutEffect(() => {
    const element = ref.current;
    if (element && element.scrollHeight > element.clientHeight + 1) {
      setTop(WRAPPED_TOP);
    }
  }, []);

  if (value.kind === GridCellKind.Text && value.allowWrapping === true) {
    return (
      <textarea
        ref={ref as RefObject<HTMLTextAreaElement | null>}
        className={classes.inPlaceTextarea}
        style={{ ...box, paddingTop: top }}
        value={text}
        readOnly={value.readonly === true}
        onChange={onInput}
      />
    );
  }

  return (
    <input
      ref={ref as RefObject<HTMLInputElement | null>}
      className={classes.inPlaceInput}
      // The line is as tall as the cell, which centres the text as the
      // canvas does; its line is a pixel shorter, which puts the text
      // where the canvas has it.
      style={{ ...box, lineHeight: `${box.height - 1}px` }}
      value={text}
      readOnly={value.readonly === true}
      onChange={onInput}
    />
  );
}

/** A number cell edited where it is; an empty input clears the number. */
export function NumberCellEditor(props: EditorProps) {
  const { value } = props;
  if (value.kind !== GridCellKind.Number) return null;
  return <InPlaceNumber {...props} value={value} />;
}

function InPlaceNumber({
  value,
  onChange,
  isHighlighted,
  validatedSelection,
  target,
  initialValue,
}: EditorProps & { value: NumberCell }) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(() => {
    if (Object.is(value.data, -0)) return "-";
    // Opened by typing, the cell holds what was typed.
    if (initialValue !== undefined) {
      return value.data === undefined ? "" : String(value.data);
    }
    // Otherwise the number as the cell shows it.
    return value.displayData ?? "";
  });
  useEditorCaret(ref, text.length, isHighlighted, validatedSelection);
  const box = cellBox(target);

  return (
    <input
      ref={ref}
      className={clsx(classes.inPlaceInput, classes.inPlaceNumber)}
      style={{ ...box, lineHeight: `${box.height - 1}px` }}
      inputMode="decimal"
      value={text}
      readOnly={value.readonly === true}
      onChange={(event) => {
        const next = event.currentTarget.value;
        setText(next);
        const parsed = parseNumber(next);
        // What is not a number yet, such as a lone minus sign, keeps the
        // number the cell had.
        if (parsed !== null) onChange({ ...value, data: parsed });
        else if (next.trim() === "") onChange({ ...value, data: undefined });
      }}
    />
  );
}

// ───────────────────────────── editors ─────────────────────────────

export type CreateChoice = (
  propertyId: string,
  name: string,
) => Promise<BaseChoice | undefined>;

/**
 * The dropdown for a select field. Single select finishes on a click; multi
 * select toggles options and finishes when the editor is left.
 */
export function makeSelectEditor(
  onCreateChoice: CreateChoice,
): ProvideEditorComponent<SelectCell> {
  return function SelectEditor({ value, onChange, onFinishedEditing }) {
    const { t } = useTranslation();
    const data = value.data;
    const multi = data.kind === "multiSelect";
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<string[]>(data.value);
    const [highlight, setHighlight] = useState(0);
    const [creating, setCreating] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      inputRef.current?.focus();
    }, []);

    const commit = (ids: string[]) =>
      onFinishedEditing({ ...value, data: { ...data, value: ids } });

    const toggle = (id: string) => {
      if (!multi) {
        commit([id]);
        return;
      }
      const next = selected.includes(id)
        ? selected.filter((entry) => entry !== id)
        : [...selected, id];
      setSelected(next);
      onChange({ ...value, data: { ...data, value: next } });
    };

    const trimmed = query.trim();
    const filtered = data.choices.filter((choice) =>
      choice.name.toLowerCase().includes(trimmed.toLowerCase()),
    );
    const canCreate =
      !!trimmed &&
      !data.choices.some(
        (choice) => choice.name.toLowerCase() === trimmed.toLowerCase(),
      );

    const create = async () => {
      if (!canCreate || creating) return;
      setCreating(true);
      const choice = await onCreateChoice(data.propertyId, trimmed);
      setCreating(false);
      if (!choice) return;
      setQuery("");
      setHighlight(0);
      if (multi) {
        const next = [...selected, choice.id];
        setSelected(next);
        onChange({ ...value, data: { ...data, value: next } });
      } else {
        commit([choice.id]);
      }
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      const last = filtered.length - 1 + (canCreate ? 1 : 0);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        setHighlight((current) => Math.min(current + 1, Math.max(last, 0)));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        setHighlight((current) => Math.max(current - 1, 0));
      } else if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        const choice = filtered[highlight];
        if (choice) toggle(choice.id);
        else if (canCreate) void create();
        else if (multi) commit(selected);
      }
    };

    return (
      <div className={classes.selectEditor}>
        <input
          ref={inputRef}
          className={classes.selectSearch}
          value={query}
          placeholder={t("Search or create an option")}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(0);
          }}
          onKeyDown={onKeyDown}
        />
        <div className={classes.optionList}>
          {filtered.map((choice, index) => (
            <button
              type="button"
              key={choice.id}
              className={clsx(
                classes.option,
                index === highlight && classes.optionActive,
              )}
              data-selected={selected.includes(choice.id) || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => toggle(choice.id)}
            >
              <span
                className={classes.optionPill}
                style={{
                  backgroundColor: getChoicePalette(choice.color, data.dark).bg,
                  color: getChoicePalette(choice.color, data.dark).text,
                }}
              >
                {choice.name}
              </span>
              {selected.includes(choice.id) && (
                <IconCheck size={14} className={classes.optionCheck} />
              )}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              className={clsx(
                classes.option,
                classes.optionCreate,
                highlight === filtered.length && classes.optionActive,
              )}
              disabled={creating}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setHighlight(filtered.length)}
              onClick={() => void create()}
            >
              <IconPlus size={14} />
              <span className={classes.optionName}>
                {t("Create")} “{trimmed}”
              </span>
            </button>
          )}
          {!filtered.length && !canCreate && (
            <div className={classes.empty}>{t("No options yet")}</div>
          )}
        </div>
        <button
          type="button"
          className={classes.clear}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => commit([])}
        >
          {t("Clear")}
        </button>
      </div>
    );
  };
}

interface ListItem {
  id: string;
  label: string;
  sub?: string;
  avatar?: { initials: string; color: string };
}

interface ListEditorProps {
  items: ListItem[];
  selected: string[];
  multi: boolean;
  placeholder: string;
  emptyText: string;
  /** The picks so far, while the editor stays open. */
  onChange: (ids: string[]) => void;
  onCommit: (ids: string[]) => void;
}

/** A list to search: one pick for a single field, toggles for many. */
function ListEditorBody({
  items,
  selected,
  multi,
  placeholder,
  emptyText,
  onChange,
  onCommit,
}: ListEditorProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const toggle = (id: string) => {
    if (!multi) {
      onCommit([id]);
      return;
    }
    onChange(
      selected.includes(id)
        ? selected.filter((entry) => entry !== id)
        : [...selected, id],
    );
  };

  const wanted = query.trim().toLowerCase();
  const filtered = items.filter(
    (item) =>
      item.label.toLowerCase().includes(wanted) ||
      (item.sub ?? "").toLowerCase().includes(wanted),
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const last = Math.max(filtered.length - 1, 0);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      setHighlight((current) => Math.min(current + 1, last));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      setHighlight((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const item = filtered[highlight];
      if (item) toggle(item.id);
      else if (multi) onCommit(selected);
    }
  };

  return (
    <div className={classes.selectEditor}>
      <input
        ref={inputRef}
        className={classes.selectSearch}
        value={query}
        placeholder={placeholder}
        onChange={(event) => {
          setQuery(event.target.value);
          setHighlight(0);
        }}
        onKeyDown={onKeyDown}
      />
      <div className={classes.optionList}>
        {filtered.map((item, index) => (
          <button
            type="button"
            key={item.id}
            className={clsx(
              classes.option,
              index === highlight && classes.optionActive,
            )}
            data-selected={selected.includes(item.id) || undefined}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setHighlight(index)}
            onClick={() => toggle(item.id)}
          >
            {item.avatar && (
              <span
                className={classes.optionAvatar}
                style={{ backgroundColor: item.avatar.color }}
              >
                {item.avatar.initials}
              </span>
            )}
            <span className={classes.optionText}>
              <span className={classes.optionName}>{item.label}</span>
              {item.sub && item.sub !== item.label && (
                <span className={classes.optionSub}>{item.sub}</span>
              )}
            </span>
            {selected.includes(item.id) && (
              <IconCheck size={14} className={classes.optionCheck} />
            )}
          </button>
        ))}
        {!filtered.length && <div className={classes.empty}>{emptyText}</div>}
      </div>
      <button
        type="button"
        className={classes.clear}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onCommit([])}
      >
        {t("Clear")}
      </button>
    </div>
  );
}

/** The dropdown for a person field: the members of the workspace. */
export function makePersonEditor(): ProvideEditorComponent<PersonCell> {
  return function PersonEditor({ value, onChange, onFinishedEditing }) {
    const { t } = useTranslation();
    const data = value.data;
    const items: ListItem[] = data.candidates.map((user) => {
      const label = userLabel(user) || user.id;
      return {
        id: user.id,
        label,
        sub: user.email ?? undefined,
        avatar: { initials: userInitials(label), color: userColor(user.id) },
      };
    });
    return (
      <ListEditorBody
        items={items}
        selected={data.value}
        multi={data.multiple}
        placeholder={t("Search members")}
        emptyText={t("No members")}
        onChange={(ids) => onChange({ ...value, data: { ...data, value: ids } })}
        onCommit={(ids) =>
          onFinishedEditing({ ...value, data: { ...data, value: ids } })
        }
      />
    );
  };
}

/** The dropdown for a relation field: the records of the base it points at. */
export function makeRelationEditor(): ProvideEditorComponent<RelationCell> {
  return function RelationEditor({ value, onChange, onFinishedEditing }) {
    const { t } = useTranslation();
    const data = value.data;
    const items: ListItem[] = data.rows.map((row) => ({
      id: row.id,
      label: row.title || t("Untitled"),
    }));
    return (
      <ListEditorBody
        items={items}
        selected={data.value}
        multi={data.multiple}
        placeholder={t("Search records")}
        emptyText={t("No records")}
        onChange={(ids) => onChange({ ...value, data: { ...data, value: ids } })}
        onCommit={(ids) =>
          onFinishedEditing({ ...value, data: { ...data, value: ids } })
        }
      />
    );
  };
}

export function makeDateEditor(): ProvideEditorComponent<DateCell> {
  return function DateEditor({ value, onFinishedEditing }) {
    const { t } = useTranslation();
    const data = value.data;
    const [text, setText] = useState(
      toDateInputValue(data.value, data.includeTime),
    );
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      try {
        input.showPicker?.();
      } catch {
        // The picker needs a user gesture; typing still works without it.
      }
    }, []);

    const commit = (raw: string) => {
      let next = "";
      if (raw) {
        next = data.includeTime
          ? (parseDate(raw) ?? "")
          : (parseDate(raw) ?? "");
      }
      onFinishedEditing({ ...value, data: { ...data, value: next } });
    };

    return (
      <div className={classes.dateEditor}>
        <input
          ref={inputRef}
          className={classes.dateInput}
          type={data.includeTime ? "datetime-local" : "date"}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            commit(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              commit(text);
            }
          }}
        />
        <button
          type="button"
          className={classes.clear}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => commit("")}
        >
          {t("Clear")}
        </button>
      </div>
    );
  };
}

// ───────────────────────────── theme ─────────────────────────────

const FONT_FAMILY =
  '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

/**
 * Grid colours for the light and the dark scheme: every cell outlined by a
 * light line, a header in the text colour, a blue line around the active
 * cell.
 */
/**
 * The background of the cell under the pointer. The grid does not paint one
 * in this version, so the table view gives the hovered cell this colour.
 */
export function hoverCellColor(dark: boolean): string {
  return dark ? "#1b1c1e" : "#f7f7f7";
}

export function getGridTheme(dark: boolean): Partial<Theme> {
  const shared: Partial<Theme> = {
    fontFamily: FONT_FAMILY,
    baseFontStyle: "13px",
    headerFontStyle: "400 13px",
    markerFontStyle: "12px",
    editorFontSize: "13px",
    cellHorizontalPadding: 12,
    cellVerticalPadding: 6,
    headerIconSize: 16,
    roundingRadius: 6,
    lineHeight: 1.4,
    checkboxMaxSize: 16,
    drilldownBorder: "rgba(0, 0, 0, 0)",
  };

  if (dark) {
    return {
      ...shared,
      bgCell: "#131416",
      bgCellMedium: "#191a1b",
      bgHeader: "#191a1b",
      bgHeaderHasFocus: "#232425",
      bgHeaderHovered: "#232425",
      bgBubble: "#232425",
      bgBubbleSelected: "#2a2b2d",
      borderColor: "#2a2b2d",
      horizontalBorderColor: "#2a2b2d",
      headerBottomBorderColor: "#2a2b2d",
      resizeIndicatorColor: "#5c8dff",
      textDark: "#d7dbdf",
      textMedium: "#898c90",
      textLight: "#898c90",
      textBubble: "#d7dbdf",
      bgIconHeader: "#191a1b",
      fgIconHeader: "#898c90",
      textHeader: "#d7dbdf",
      textGroupHeader: "#d7dbdf",
      textHeaderSelected: "#d7dbdf",
      accentColor: "#5c8dff",
      accentLight: "#1e2a44",
      accentFg: "#ffffff",
      linkColor: "#8b5cf6",
      bgSearchResult: "#1e3a5f",
    };
  }

  return {
    ...shared,
    bgCell: "#ffffff",
    bgCellMedium: "#f7f7f8",
    bgHeader: "#ffffff",
    bgHeaderHasFocus: "#f5f6f7",
    bgHeaderHovered: "#f5f6f7",
    bgBubble: "#f1f3f5",
    bgBubbleSelected: "#e4e4e7",
    borderColor: "#dee0e3",
    horizontalBorderColor: "#dee0e3",
    headerBottomBorderColor: "#dee0e3",
    resizeIndicatorColor: "#336df4",
    textDark: "#1f2329",
    textMedium: "#646a73",
    textLight: "#8f959e",
    textBubble: "#1f2329",
    bgIconHeader: "#ffffff",
    fgIconHeader: "#646a73",
    textHeader: "#1f2329",
    textGroupHeader: "#1f2329",
    textHeaderSelected: "#1f2329",
    accentColor: "#336df4",
    accentLight: "#eef2ff",
    accentFg: "#ffffff",
    linkColor: "#336df4",
    bgSearchResult: "#dbeafe",
  };
}

export { EMPTY_TEXT_CELL };
