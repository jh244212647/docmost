import { useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Drawer,
  MultiSelect,
  Select,
  Textarea,
  TextInput,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { IconTrash } from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type { BaseProperty, BaseRow } from "@/features/bases/types";
import { getChoices } from "@/features/bases/utils/colors";
import {
  cellValue,
  isReadOnlyType,
  userLabel,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { FIELD_TYPE_ICONS } from "@/features/bases/utils/field-icons";
import {
  formatDate,
  parseDate,
  parseNumber,
  toDateInputValue,
} from "@/features/bases/utils/format";
import { CellValue } from "@/features/bases/components/cell-display";
import classes from "@/features/bases/styles/views.module.css";

/** A text control that saves when it is left or Enter is pressed. */
function TextControl({
  value,
  onCommit,
  disabled,
  multiline,
  numeric,
  large,
}: {
  value: string;
  onCommit: (next: string) => void;
  disabled: boolean;
  multiline?: boolean;
  numeric?: boolean;
  large?: boolean;
}) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  const commit = () => {
    if (text !== value) onCommit(text);
  };

  const shared = {
    value: text,
    disabled,
    onChange: (event: { currentTarget: { value: string } }) =>
      setText(event.currentTarget.value),
    onBlur: commit,
    onKeyDown: (
      event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      if (event.key === "Enter" && !multiline) {
        event.preventDefault();
        event.currentTarget.blur();
      }
    },
  };

  if (multiline) {
    return <Textarea size="xs" autosize minRows={2} maxRows={8} {...shared} />;
  }
  return (
    <TextInput
      size={large ? "md" : "xs"}
      variant={large ? "unstyled" : "default"}
      className={large ? classes.drawerTitle : undefined}
      inputMode={numeric ? "decimal" : undefined}
      {...shared}
    />
  );
}

function idsOf(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === "string");
  }
  return typeof value === "string" && value ? [value] : [];
}

function FieldControl({
  property,
  row,
  editable,
  mutations,
  dark,
  ctx,
}: {
  property: BaseProperty;
  row: BaseRow;
  editable: boolean;
  mutations: BaseMutations;
  dark: boolean;
  ctx: BaseContext;
}) {
  const { t } = useTranslation();
  const value = cellValue(row, property, ctx);
  const commit = (next: unknown) => {
    if (editable) void mutations.updateCell(row.id, property.id, next);
  };

  // A formula and the fields the server fills in are shown, not typed.
  if (!editable || isReadOnlyType(property.type)) {
    return <CellValue property={property} row={row} dark={dark} ctx={ctx} />;
  }

  // A field that takes one value or many, as a list to pick from.
  const picker = (
    options: Array<{ value: string; label: string }>,
    multiple: boolean,
  ) => {
    const ids = idsOf(value);
    return multiple ? (
      <MultiSelect
        size="xs"
        data={options}
        value={ids}
        onChange={(next) => commit(next.length ? next : null)}
        clearable
        searchable
      />
    ) : (
      <Select
        size="xs"
        data={options}
        value={ids[0] ?? null}
        onChange={(next) => commit(next)}
        clearable
        searchable
      />
    );
  };

  switch (property.type) {
    case "checkbox":
      return (
        <Checkbox
          size="xs"
          checked={value === true}
          onChange={(event) => commit(event.currentTarget.checked)}
        />
      );
    case "select":
      return (
        <Select
          size="xs"
          data={getChoices(property.typeOptions).map((choice) => ({
            value: choice.id,
            label: choice.name,
          }))}
          value={typeof value === "string" ? value : null}
          onChange={(next) => commit(next)}
          clearable
          searchable
        />
      );
    case "multiSelect": {
      const ids = Array.isArray(value)
        ? value.filter((id): id is string => typeof id === "string")
        : [];
      return (
        <MultiSelect
          size="xs"
          data={getChoices(property.typeOptions).map((choice) => ({
            value: choice.id,
            label: choice.name,
          }))}
          value={ids}
          onChange={(next) => commit(next.length ? next : null)}
          clearable
          searchable
        />
      );
    }
    case "person":
      return picker(
        ctx.users.map((user) => ({
          value: user.id,
          label: userLabel(user) || user.email || user.id,
        })),
        property.typeOptions?.multiple === true,
      );
    case "relation":
      return picker(
        (ctx.relations[property.id]?.rows ?? []).map((entry) => ({
          value: entry.id,
          label: entry.title || t("Untitled"),
        })),
        property.typeOptions?.multiple !== false,
      );
    case "number":
      return (
        <TextControl
          value={typeof value === "number" ? String(value) : ""}
          numeric
          onCommit={(text) => commit(text.trim() ? parseNumber(text) : null)}
          disabled={false}
        />
      );
    case "date": {
      const includeTime = property.typeOptions?.includeTime === true;
      return (
        <TextInput
          size="xs"
          type={includeTime ? "datetime-local" : "date"}
          value={toDateInputValue(value, includeTime)}
          onChange={(event) => {
            const text = event.currentTarget.value;
            commit(text ? parseDate(text) : null);
          }}
        />
      );
    }
    default:
      return (
        <TextControl
          value={typeof value === "string" ? value : ""}
          multiline={property.type === "longText"}
          onCommit={(text) => commit(text.trim() ? text : null)}
          disabled={false}
        />
      );
  }
}

export function RecordDrawer({
  row,
  properties,
  editable,
  mutations,
  ctx,
  onClose,
}: {
  row: BaseRow | null;
  properties: BaseProperty[];
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const primary = properties.find((property) => property.isPrimary);

  return (
    <Drawer
      opened={!!row}
      onClose={onClose}
      position="right"
      size={460}
      title={t("Record details")}
    >
      {row && (
        <div className={classes.drawer}>
          {primary && (
            <div className={classes.drawerTitleRow}>
              <TextControl
                large
                value={
                  typeof row.cells[primary.id] === "string"
                    ? row.cells[primary.id]
                    : ""
                }
                onCommit={(text) =>
                  void mutations.updateCell(row.id, primary.id, text.trim() ? text : null)
                }
                disabled={!editable || isReadOnlyType(primary.type)}
              />
            </div>
          )}

          {properties
            .filter((property) => !property.isPrimary)
            .map((property) => {
              const Icon = FIELD_TYPE_ICONS[property.type];
              return (
                <div className={classes.drawerField} key={property.id}>
                  <div className={classes.drawerLabel}>
                    <Icon size={15} stroke={1.75} />
                    <span>{property.name}</span>
                  </div>
                  <div className={classes.drawerValue}>
                    <FieldControl
                      property={property}
                      row={row}
                      editable={editable}
                      mutations={mutations}
                      dark={dark}
                      ctx={ctx}
                    />
                  </div>
                </div>
              );
            })}

          <div className={classes.drawerMeta}>
            <span>
              {t("Created")} {formatDate(row.createdAt, true)}
            </span>
            <span>
              {t("Last updated")} {formatDate(row.updatedAt, true)}
            </span>
          </div>

          {editable && (
            <Button
              size="xs"
              variant="subtle"
              color="red"
              leftSection={<IconTrash size={14} />}
              className={classes.drawerDelete}
              onClick={() => {
                void mutations.removeRows([row.id]);
                onClose();
              }}
            >
              {t("Delete record")}
            </Button>
          )}
        </div>
      )}
    </Drawer>
  );
}
