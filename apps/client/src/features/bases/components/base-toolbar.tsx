import { useState } from "react";
import {
  Button,
  Menu,
  Popover,
  Select,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconCalendarEvent,
  IconDots,
  IconForms,
  IconLayoutKanban,
  IconPhoto,
  IconPlus,
  IconSearch,
  IconStack2,
  IconTable,
  IconTimeline,
  IconTrash,
  type TablerIcon,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseView,
  BaseViewType,
  RowHeight,
} from "@/features/bases/types";
import { uniqueName } from "@/features/bases/utils/format";
import type { BaseContext } from "@/features/bases/utils/cells";
import {
  FieldsPanel,
  FilterPanel,
  GroupPanel,
  SortPanel,
  StatsPanel,
} from "@/features/bases/components/view-panels";
import {
  ToolbarIconButton,
} from "@/features/bases/components/toolbar-button";
import classes from "@/features/bases/styles/base.module.css";

const VIEW_ICONS: Record<BaseViewType, TablerIcon> = {
  table: IconTable,
  kanban: IconLayoutKanban,
  gallery: IconPhoto,
  calendar: IconCalendarEvent,
  gantt: IconTimeline,
  form: IconForms,
};

const VIEW_LABELS: Record<BaseViewType, string> = {
  table: "Grid",
  kanban: "Kanban",
  gallery: "Gallery",
  calendar: "Calendar",
  gantt: "Gantt",
  form: "Form",
};

/** The view types there is a view for. */
export const VIEW_TYPE_OPTIONS: Array<{ type: BaseViewType; label: string }> = [
  { type: "table", label: "Grid" },
  { type: "kanban", label: "Kanban" },
  { type: "gallery", label: "Gallery" },
  { type: "calendar", label: "Calendar" },
  { type: "gantt", label: "Gantt" },
  { type: "form", label: "Form" },
];

const ROW_HEIGHT_LABELS: Array<{ value: RowHeight; label: string }> = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "tall", label: "Tall" },
];

interface BaseToolbarProps {
  views: BaseView[];
  activeView: BaseView;
  properties: BaseProperty[];
  onSelectView: (viewId: string) => void;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  searchOpen: boolean;
  onToggleSearch: () => void;
}

export default function BaseToolbar({
  views,
  activeView,
  properties,
  onSelectView,
  editable,
  mutations,
  ctx,
  searchOpen,
  onToggleSearch,
}: BaseToolbarProps) {
  const { t } = useTranslation();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<BaseViewType>(activeView.type);

  const canDeleteView = views.length > 1;

  const addView = async (viewType: BaseViewType) => {
    const label = VIEW_TYPE_OPTIONS.find((option) => option.type === viewType)?.label;
    const created = await mutations.addView({
      name: uniqueName(
        t(label ?? "Grid"),
        views.map((view) => view.name),
      ),
      type: viewType,
    });
    if (created) onSelectView(created.id);
  };

  const openOptions = () => {
    setName(activeView.name);
    setType(activeView.type);
    setOptionsOpen(true);
  };

  const save = () => {
    const trimmed = name.trim();
    const patch: { name?: string; type?: BaseViewType } = {};
    if (trimmed && trimmed !== activeView.name) patch.name = trimmed;
    if (type !== activeView.type) patch.type = type;
    if (patch.name || patch.type) void mutations.patchView(activeView.id, patch);
    setOptionsOpen(false);
  };

  return (
    <>
      <div className={classes.tabsRow}>
        <div className={classes.viewTabs} role="tablist">
          {views.map((view) => {
            const Icon = VIEW_ICONS[view.type] ?? IconTable;
            return (
              <button
                type="button"
                key={view.id}
                role="tab"
                aria-selected={view.id === activeView.id}
                className={classes.viewTab}
                data-active={view.id === activeView.id || undefined}
                onClick={() => onSelectView(view.id)}
              >
                <Icon size={16} stroke={1.75} />
                {view.name}
              </button>
            );
          })}
          {editable && (
            <Menu position="bottom-start" withinPortal shadow="md" radius="md">
              <Menu.Target>
                <button
                  type="button"
                  className={classes.addViewButton}
                  aria-label={t("Add view")}
                >
                  <IconPlus size={16} />
                </button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{t("Add view")}</Menu.Label>
                {VIEW_TYPE_OPTIONS.map((option) => {
                  const Icon = VIEW_ICONS[option.type];
                  return (
                    <Menu.Item
                      key={option.type}
                      leftSection={<Icon size={16} stroke={1.75} />}
                      onClick={() => void addView(option.type)}
                    >
                      {t(option.label)}
                    </Menu.Item>
                  );
                })}
              </Menu.Dropdown>
            </Menu>
          )}
        </div>

        {editable && (
          <Popover
            opened={optionsOpen}
            onDismiss={() => setOptionsOpen(false)}
            position="bottom-end"
            withinPortal
            shadow="md"
            radius="md"
            transitionProps={{ duration: 0 }}
          >
            <Popover.Target>
              <ToolbarIconButton
                icon={IconDots}
                aria-label={t("View options")}
                onClick={openOptions}
              />
            </Popover.Target>
            <Popover.Dropdown>
              <TextInput
                size="xs"
                label={t("View name")}
                value={name}
                autoFocus
                data-autofocus
                mb="xs"
                onChange={(event) => setName(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    save();
                  }
                }}
              />
              <Select
                comboboxProps={{ withinPortal: false }}
                size="xs"
                label={t("View type")}
                mb="xs"
                allowDeselect={false}
                data={VIEW_TYPE_OPTIONS.map((option) => ({
                  value: option.type,
                  label: t(option.label),
                }))}
                value={type}
                onChange={(value) => value && setType(value as BaseViewType)}
              />
              <div className={classes.popoverActions}>
                <Button size="xs" variant="subtle" color="gray" onClick={save}>
                  {t("Save")}
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  color="red"
                  leftSection={<IconTrash size={14} />}
                  disabled={!canDeleteView}
                  title={
                    canDeleteView
                      ? undefined
                      : t("The last view cannot be deleted")
                  }
                  onClick={() => {
                    setOptionsOpen(false);
                    void mutations.removeView(activeView.id);
                  }}
                >
                  {t("Delete view")}
                </Button>
              </div>
            </Popover.Dropdown>
          </Popover>
        )}
      </div>

      <div className={classes.toolbar}>
        <FieldsPanel view={activeView} properties={properties} mutations={mutations} ctx={ctx} />
        <FilterPanel view={activeView} properties={properties} mutations={mutations} ctx={ctx} />
        <SortPanel view={activeView} properties={properties} mutations={mutations} ctx={ctx} />
        {activeView.type === "table" && (
          <GroupPanel view={activeView} properties={properties} mutations={mutations} ctx={ctx} />
        )}
        {activeView.type === "table" && (
          <StatsPanel view={activeView} properties={properties} mutations={mutations} ctx={ctx} />
        )}

        <span className={classes.toolbarSpacer} />

        {activeView.type === "table" && (
          <Menu position="bottom-end" withinPortal shadow="md" radius="md">
            <Menu.Target>
              <Tooltip label={t("Row height")} withArrow>
                <ToolbarIconButton
                  icon={IconStack2}
                  aria-label={t("Row height")}
                />
              </Tooltip>
            </Menu.Target>
            <Menu.Dropdown>
              {ROW_HEIGHT_LABELS.map((option) => (
                <Menu.Item
                  key={option.value}
                  onClick={() =>
                    void mutations.patchView(activeView.id, {
                      config: { ...activeView.config, rowHeight: option.value },
                    })
                  }
                  rightSection={
                    (activeView.config.rowHeight ?? "short") === option.value ? (
                      <span aria-hidden>✓</span>
                    ) : undefined
                  }
                >
                  {t(option.label)}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        )}

        {activeView.type === "table" && (
          <Tooltip label={t("Search")} withArrow>
            <ToolbarIconButton
              icon={IconSearch}
              aria-label={t("Search")}
              data-active={searchOpen || undefined}
              onClick={onToggleSearch}
            />
          </Tooltip>
        )}

        {editable && (
          <button
            type="button"
            className={classes.primaryButton}
            onClick={() => void mutations.addRow()}
          >
            <IconPlus size={16} stroke={2} />
            {t("Add record")}
          </button>
        )}
      </div>
    </>
  );
}

export { VIEW_ICONS, VIEW_LABELS };
