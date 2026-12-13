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
  IconAdjustmentsHorizontal,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconCalendarEvent,
  IconForms,
  IconLayoutDashboard,
  IconLayoutKanban,
  IconPhoto,
  IconPlus,
  IconSearch,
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
} from "@/features/bases/types";
import { uniqueName } from "@/features/bases/utils/format";
import type { BaseContext } from "@/features/bases/utils/cells";
import {
  ColorPanel,
  FieldsPanel,
  FilterPanel,
  GroupPanel,
  RowHeightPanel,
  SortPanel,
  StatsSettings,
} from "@/features/bases/components/view-panels";
import {
  ToolbarButton,
  ToolbarIconButton,
} from "@/features/bases/components/toolbar-button";
import classes from "@/features/bases/styles/base.module.css";
import viewClasses from "@/features/bases/styles/views.module.css";

const VIEW_ICONS: Record<BaseViewType, TablerIcon> = {
  table: IconTable,
  kanban: IconLayoutKanban,
  gallery: IconPhoto,
  calendar: IconCalendarEvent,
  gantt: IconTimeline,
  form: IconForms,
  dashboard: IconLayoutDashboard,
};

const VIEW_LABELS: Record<BaseViewType, string> = {
  table: "Grid",
  kanban: "Kanban",
  gallery: "Gallery",
  calendar: "Calendar",
  gantt: "Gantt",
  form: "Form",
  dashboard: "Dashboard",
};

/** The view types there is a view for. */
export const VIEW_TYPE_OPTIONS: Array<{ type: BaseViewType; label: string }> = [
  { type: "table", label: "Grid" },
  { type: "kanban", label: "Kanban" },
  { type: "gallery", label: "Gallery" },
  { type: "calendar", label: "Calendar" },
  { type: "gantt", label: "Gantt" },
  { type: "form", label: "Form" },
  { type: "dashboard", label: "Dashboard" },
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
  /** Where the view being shown puts its own controls. */
  slotRef: (element: HTMLDivElement | null) => void;
  /** Where it puts the controls that go at the right end. */
  rightSlotRef: (element: HTMLDivElement | null) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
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
  slotRef,
  rightSlotRef,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: BaseToolbarProps) {
  const { t } = useTranslation();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<BaseViewType>(activeView.type);

  const canDeleteView = views.length > 1;
  const isTable = activeView.type === "table";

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
    setOptionsOpen((open) => !open);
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
      </div>

      {activeView.type !== "dashboard" && (
      <div className={classes.toolbar}>
        {editable && (
          <button
            type="button"
            className={classes.addRecordButton}
            onClick={() => void mutations.addRow()}
          >
            <IconPlus size={16} stroke={1.75} />
            {t("Add record")}
          </button>
        )}

        <div className={classes.toolbarSlot} ref={slotRef} />

        <FieldsPanel
          view={activeView}
          properties={properties}
          mutations={mutations}
          ctx={ctx}
        />

        {editable && (
          <Popover
            opened={optionsOpen}
            onChange={setOptionsOpen}
            position="bottom-start"
            withinPortal
            shadow="md"
            radius="md"
            width={320}
            offset={4}
            transitionProps={{ duration: 0 }}
          >
            <Popover.Target>
              <ToolbarButton
                icon={IconAdjustmentsHorizontal}
                label={t("View settings")}
                aria-label={t("View settings")}
                onClick={openOptions}
              />
            </Popover.Target>
            <Popover.Dropdown>
              <div className={viewClasses.panel}>
                <TextInput
                  size="xs"
                  label={t("View name")}
                  value={name}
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
                  allowDeselect={false}
                  data={VIEW_TYPE_OPTIONS.map((option) => ({
                    value: option.type,
                    label: t(option.label),
                  }))}
                  value={type}
                  onChange={(value) => value && setType(value as BaseViewType)}
                />

                {isTable && (
                  <StatsSettings
                    view={activeView}
                    properties={properties}
                    mutations={mutations}
                    ctx={ctx}
                  />
                )}

                <div className={viewClasses.panelActions}>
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
              </div>
            </Popover.Dropdown>
          </Popover>
        )}

        <FilterPanel
          view={activeView}
          properties={properties}
          mutations={mutations}
          ctx={ctx}
        />
        {isTable && (
          <GroupPanel
            view={activeView}
            properties={properties}
            mutations={mutations}
            ctx={ctx}
          />
        )}
        <SortPanel
          view={activeView}
          properties={properties}
          mutations={mutations}
          ctx={ctx}
        />
        {isTable && (
          <RowHeightPanel
            view={activeView}
            properties={properties}
            mutations={mutations}
            ctx={ctx}
          />
        )}
        {isTable && (
          <ColorPanel
            view={activeView}
            properties={properties}
            mutations={mutations}
            ctx={ctx}
          />
        )}

        <span className={classes.toolbarSpacer} />

        <div className={classes.toolbarSlot} ref={rightSlotRef} />

        {isTable && editable && (
          <>
            <Tooltip label={t("Undo")} withArrow>
              <ToolbarIconButton
                icon={IconArrowBackUp}
                aria-label={t("Undo")}
                disabled={!canUndo}
                onClick={onUndo}
              />
            </Tooltip>
            <Tooltip label={t("Redo")} withArrow>
              <ToolbarIconButton
                icon={IconArrowForwardUp}
                aria-label={t("Redo")}
                disabled={!canRedo}
                onClick={onRedo}
              />
            </Tooltip>
          </>
        )}

        {isTable && (
          <Tooltip label={t("Search")} withArrow>
            <ToolbarIconButton
              icon={IconSearch}
              aria-label={t("Search")}
              data-active={searchOpen || undefined}
              onClick={onToggleSearch}
            />
          </Tooltip>
        )}
      </div>
      )}
    </>
  );
}

export { VIEW_ICONS, VIEW_LABELS };
