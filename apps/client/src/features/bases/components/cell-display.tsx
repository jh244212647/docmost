import { IconSquare, IconSquareCheckFilled } from "@tabler/icons-react";
import type {
  BaseChoice,
  BaseProperty,
  BaseRow,
  BaseUser,
} from "@/features/bases/types";
import { getChoicePalette, getChoices } from "@/features/bases/utils/colors";
import {
  cellValue,
  findUser,
  formulaCell,
  formulaDisplay,
  makeContext,
  relationTitles,
  userColor,
  userInitials,
  userLabel,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { formatDate, formatNumber } from "@/features/bases/utils/format";
import { isEmptyValue } from "@/features/bases/utils/view-engine";
import classes from "@/features/bases/styles/views.module.css";

export function ChoicePill({
  choice,
  dark,
}: {
  choice: BaseChoice;
  dark: boolean;
}) {
  const palette = getChoicePalette(choice.color, dark);
  return (
    <span
      className={classes.pill}
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      {choice.name}
    </span>
  );
}

/** A person: their initials on a coloured circle, then their name. */
export function PersonTag({ id, users }: { id: string; users: BaseUser[] }) {
  const label = userLabel(findUser(users, id));
  return (
    <span className={classes.person}>
      <span
        className={classes.personAvatar}
        style={{ backgroundColor: label ? userColor(id) : undefined }}
      >
        {userInitials(label)}
      </span>
      <span className={classes.personName}>{label || "—"}</span>
    </span>
  );
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function choiceIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string");
  return typeof value === "string" && value ? [value] : [];
}

/** A field's value in a record as it reads outside the grid: on a card, a bar or a panel. */
export function CellValue({
  property,
  row,
  dark,
  ctx,
}: {
  property: BaseProperty;
  row: BaseRow;
  dark: boolean;
  ctx?: BaseContext;
}) {
  if (property.type === "formula") {
    // Without a context a formula can only read the record it belongs to.
    const context = ctx ?? makeContext({ properties: [property], rows: [row] });
    const shown = formulaDisplay(property, formulaCell(row, property, context));
    if (shown.kind === "error") {
      return <span className={classes.formulaError}>{shown.text}</span>;
    }
    if (shown.kind === "boolean") {
      return shown.text === "true" ? (
        <IconSquareCheckFilled size={16} className={classes.checkboxOn} />
      ) : (
        <IconSquare size={16} className={classes.checkboxOff} />
      );
    }
    if (!shown.text) return <span className={classes.emptyValue}>—</span>;
    return <span className={classes.value}>{shown.text}</span>;
  }

  const value = cellValue(row, property, ctx);
  if (isEmptyValue(value)) {
    return <span className={classes.emptyValue}>—</span>;
  }

  switch (property.type) {
    case "select":
    case "multiSelect": {
      const choices = getChoices(property.typeOptions);
      const selected = choiceIds(value)
        .map((id) => choices.find((choice) => choice.id === id))
        .filter((choice): choice is BaseChoice => !!choice);
      return (
        <span className={classes.pillRow}>
          {selected.map((choice) => (
            <ChoicePill key={choice.id} choice={choice} dark={dark} />
          ))}
        </span>
      );
    }
    case "person":
    case "createdBy":
    case "updatedBy":
      return (
        <span className={classes.pillRow}>
          {choiceIds(value).map((id) => (
            <PersonTag key={id} id={id} users={ctx?.users ?? []} />
          ))}
        </span>
      );
    case "relation":
      return (
        <span className={classes.pillRow}>
          {relationTitles(ctx?.relations[property.id], value).map(
            (title, index) => (
              <span className={classes.relationChip} key={`${title}-${index}`}>
                {title}
              </span>
            ),
          )}
        </span>
      );
    case "checkbox":
      return value === true ? (
        <IconSquareCheckFilled size={16} className={classes.checkboxOn} />
      ) : (
        <IconSquare size={16} className={classes.checkboxOff} />
      );
    case "number":
      return (
        <span className={classes.value}>
          {formatNumber(Number(value), property.typeOptions)}
        </span>
      );
    case "date":
    case "createdTime":
    case "updatedTime":
      return (
        <span className={classes.value}>
          {formatDate(value, property.typeOptions?.includeTime === true)}
        </span>
      );
    case "url": {
      const text = asText(value);
      return (
        <a
          className={classes.link}
          href={text}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(event) => event.stopPropagation()}
        >
          {text}
        </a>
      );
    }
    case "email": {
      const text = asText(value);
      return (
        <a
          className={classes.link}
          href={`mailto:${text}`}
          onClick={(event) => event.stopPropagation()}
        >
          {text}
        </a>
      );
    }
    default:
      return <span className={classes.value}>{asText(value)}</span>;
  }
}

/** The record's name: its primary field, or a placeholder when that is empty. */
export function recordTitle(
  row: BaseRow,
  primary: BaseProperty | undefined,
  placeholder: string,
  ctx?: BaseContext,
): string {
  const value = primary ? cellValue(row, primary, ctx) : undefined;
  const text = typeof value === "string" ? value.trim() : "";
  return text || placeholder;
}
