import { useMemo, useRef, useState } from "react";
import {
  Button,
  Menu,
  Popover,
  Select,
  Text,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconChevronDown,
  IconEye,
  IconEyeOff,
  IconPlus,
  IconSettings,
  IconStack2,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  KanbanConfig,
} from "@/features/bases/types";
import { makeChoiceId, uniqueName } from "@/features/bases/utils/format";
import { cellValue, type BaseContext } from "@/features/bases/utils/cells";
import { FIELD_TYPE_ICONS } from "@/features/bases/utils/field-icons";
import { ROW_DRAG_TYPE } from "@/features/bases/utils/embed-events";
import {
  canGroupBy,
  groupRows,
  isEmptyValue,
  valueForGroup,
  type RowGroup,
} from "@/features/bases/utils/view-engine";
import {
  CellValue,
  ChoicePill,
  recordTitle,
} from "@/features/bases/components/cell-display";
import { ToolbarButton } from "@/features/bases/components/toolbar-button";
import classes from "@/features/bases/styles/views.module.css";

interface KanbanViewProps {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  onOpenRecord: (rowId: string) => void;
}

/** Adds a record to a column: its title is typed, its group is the column. */
function QuickAdd({
  group,
  groupProperty,
  primary,
  mutations,
}: {
  group: RowGroup;
  groupProperty: BaseProperty;
  primary: BaseProperty | undefined;
  mutations: BaseMutations;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  const submit = () => {
    const text = title.trim();
    if (!text) return;
    const cells: Record<string, unknown> = { [groupProperty.id]: group.value };
    if (primary) cells[primary.id] = text;
    void mutations.addRow({ cells });
    setTitle("");
  };

  return (
    <div className={classes.kanbanFooter}>
      {open ? (
        <input
          className={classes.kanbanAddInput}
          autoFocus
          value={title}
          placeholder={t("Record title")}
          onChange={(event) => setTitle(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            } else if (event.key === "Escape") {
              setOpen(false);
              setTitle("");
            }
          }}
          onBlur={() => {
            if (!title.trim()) setOpen(false);
          }}
        />
      ) : (
        <button
          type="button"
          className={classes.kanbanAdd}
          aria-label={t("Add record")}
          onClick={() => setOpen(true)}
        >
          <IconPlus size={20} />
        </button>
      )}
    </div>
  );
}

export default function KanbanView({
  properties,
  rows,
  view,
  editable,
  mutations,
  ctx,
  onOpenRecord,
}: KanbanViewProps) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const config: KanbanConfig = view.config.kanban ?? {};
  const groupable = useMemo(() => properties.filter(canGroupBy), [properties]);
  const groupProperty =
    groupable.find((property) => property.id === config.groupBy) ??
    groupable[0];
  const primary = properties.find((property) => property.isPrimary);

  const [dragRowId, setDragRowId] = useState<string | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const dragRowRef = useRef<string | null>(null);

  const patchConfig = (patch: KanbanConfig) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, kanban: { ...config, ...patch } },
    });
  };

  const createStatusField = async () => {
    const created = await mutations.addProperty({
      name: uniqueName(
        t("Status"),
        properties.map((property) => property.name),
      ),
      type: "select",
      typeOptions: {
        choices: [
          { id: makeChoiceId(), name: t("To do"), color: "gray" },
          { id: makeChoiceId(), name: t("In progress"), color: "blue" },
          { id: makeChoiceId(), name: t("Done"), color: "green" },
        ],
      },
    });
    if (created) patchConfig({ groupBy: created.id });
  };

  if (!groupProperty) {
    return (
      <div className={classes.emptyState}>
        <Text size="sm" c="dimmed" maw={360} ta="center">
          {t(
            "A kanban view groups records by the options of a single select, multi select or checkbox field.",
          )}
        </Text>
        {editable && (
          <Button size="xs" variant="light" onClick={() => void createStatusField()}>
            {t("Create a status field")}
          </Button>
        )}
      </div>
    );
  }

  const groups = groupRows(rows, groupProperty, ctx);
  const cardCandidates = properties.filter(
    (property) => !property.isPrimary && property.id !== groupProperty.id,
  );
  const cardFields = (
    config.cardFields ??
    cardCandidates
      .filter((property) => !view.config.fields?.[property.id]?.hidden)
      .slice(0, 3)
      .map((property) => property.id)
  )
    .map((id) => cardCandidates.find((property) => property.id === id))
    .filter((property): property is BaseProperty => !!property);

  const toggleCardField = (propertyId: string) => {
    const next = cardFields.some((property) => property.id === propertyId)
      ? cardFields
          .filter((property) => property.id !== propertyId)
          .map((property) => property.id)
      : [...cardFields.map((property) => property.id), propertyId];
    patchConfig({ cardFields: next });
  };

  const onDrop = (group: RowGroup) => {
    const rowId = dragRowRef.current;
    dragRowRef.current = null;
    setDragRowId(null);
    setDropKey(null);
    if (!editable || !rowId) return;
    const row = rows.find((entry) => entry.id === rowId);
    if (!row) return;
    const current = cellValue(row, groupProperty, ctx);
    const next = valueForGroup(groupProperty, group, current);
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      void mutations.updateCell(row.id, groupProperty.id, next);
    }
  };

  return (
    <div className={classes.kanban}>
      <div className={classes.viewHeader}>
        <Popover position="bottom-start" withinPortal shadow="md" radius="md">
          <Popover.Target>
            <ToolbarButton
              icon={IconStack2}
              label={t("Stacked by {{field}}", { field: groupProperty.name })}
            />
          </Popover.Target>
          <Popover.Dropdown>
            <Select
              comboboxProps={{ withinPortal: false }}
              size="xs"
              label={t("Group by")}
              allowDeselect={false}
              data={groupable.map((property) => ({
                value: property.id,
                label: property.name,
              }))}
              value={groupProperty.id}
              onChange={(value) => value && patchConfig({ groupBy: value })}
            />
          </Popover.Dropdown>
        </Popover>

        {cardCandidates.length > 0 && (
          <Menu position="bottom-start" withinPortal shadow="md" radius="md">
            <Menu.Target>
              <ToolbarButton icon={IconSettings} label={t("Customize cards")} />
            </Menu.Target>
            <Menu.Dropdown mah={320} style={{ overflowY: "auto" }}>
              <Menu.Label>{t("Card fields")}</Menu.Label>
              {cardCandidates.map((property) => {
                const shown = cardFields.some((entry) => entry.id === property.id);
                return (
                  <Menu.Item
                    key={property.id}
                    leftSection={
                      shown ? <IconEye size={15} /> : <IconEyeOff size={15} />
                    }
                    onClick={() => toggleCardField(property.id)}
                  >
                    {property.name}
                  </Menu.Item>
                );
              })}
            </Menu.Dropdown>
          </Menu>
        )}
      </div>

      <div className={classes.kanbanColumns}>
        {groups.map((group) => {
          const isEmptyGroup =
            group.key === "" && groupProperty.type !== "checkbox";
          const label = isEmptyGroup ? t("No option") : t(group.label);
          return (
            <div
              key={group.key || "__none__"}
              className={classes.kanbanColumn}
              data-drop={dropKey === group.key || undefined}
              onDragOver={(event) => {
                if (!editable || !dragRowRef.current) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (dropKey !== group.key) setDropKey(group.key);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                  setDropKey((current) => (current === group.key ? null : current));
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                onDrop(group);
              }}
            >
              <div className={classes.kanbanColumnHeader}>
                <span className={classes.kanbanColumnName}>
                  {group.color ? (
                    <ChoicePill
                      choice={{
                        id: group.key,
                        name: group.label,
                        color: group.color,
                      }}
                      dark={dark}
                    />
                  ) : (
                    <span
                      className={
                        isEmptyGroup
                          ? classes.kanbanNoOption
                          : classes.kanbanPlainLabel
                      }
                    >
                      {label}
                    </span>
                  )}
                </span>
                <span className={classes.kanbanCount}>{group.rows.length}</span>
                <IconChevronDown size={20} className={classes.kanbanChevron} />
              </div>

              <div className={classes.kanbanCards}>
                {group.rows.map((row) => (
                  <div className={classes.kanbanCardWrap} key={row.id}>
                    <div
                      className={classes.kanbanCard}
                      data-kanban-card
                      data-dragging={dragRowId === row.id || undefined}
                      draggable={editable}
                      onDragStart={(event) => {
                        dragRowRef.current = row.id;
                        setDragRowId(row.id);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData(ROW_DRAG_TYPE, row.id);
                        event.dataTransfer.setData("text/plain", row.id);
                      }}
                      onDragEnd={() => {
                        dragRowRef.current = null;
                        setDragRowId(null);
                        setDropKey(null);
                      }}
                      onClick={() => onOpenRecord(row.id)}
                    >
                      <div className={classes.kanbanCardTitle}>
                        {recordTitle(row, primary, t("Untitled"), ctx)}
                      </div>
                      {cardFields.map((property) => {
                        if (isEmptyValue(cellValue(row, property, ctx))) return null;
                        const Icon = FIELD_TYPE_ICONS[property.type];
                        return (
                          <div className={classes.kanbanCardField} key={property.id}>
                            <div className={classes.kanbanCardFieldLabel}>
                              <Icon size={16} stroke={1.75} />
                              <span>{property.name}</span>
                            </div>
                            <CellValue
                              property={property}
                              row={row}
                              dark={dark}
                              ctx={ctx}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {editable && (
                <QuickAdd
                  group={group}
                  groupProperty={groupProperty}
                  primary={primary}
                  mutations={mutations}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
