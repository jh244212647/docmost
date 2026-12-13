import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Menu,
  Popover,
  SegmentedControl,
  Select,
  TextInput,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconArrowDown,
  IconArrowUp,
  IconDots,
  IconLayoutDashboard,
  IconMaximize,
  IconMinimize,
  IconPalette,
  IconPlus,
  IconSettings,
  IconTrash,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  DashboardConfig,
  DashboardTheme,
  DashboardWidget,
  DashboardWidgetType,
} from "@/features/bases/types";
import {
  userColor,
  userInitials,
  userLabel,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { getChoices } from "@/features/bases/utils/colors";
import {
  DATE_PRESET_LABELS,
  DATE_PRESETS,
  defaultFilterFields,
  defaultWidgets,
  makeWidget,
  matchesQuickFilter,
  WIDGET_LABELS,
  WIDGET_SPANS,
  WIDGET_TYPES,
  WIDGET_USES_SERIES,
} from "@/features/bases/utils/dashboard";
import KanbanView from "@/features/bases/components/kanban-view";
import { FilterPanel } from "@/features/bases/components/view-panels";
import {
  CountdownWidget,
  FunnelWidget,
  HeatmapWidget,
  RankingWidget,
  SankeyWidget,
  StackedBarsWidget,
  StackedColumnsWidget,
  StatWidget,
  type WidgetProps,
} from "@/features/bases/components/dashboard-widgets";
import classes from "@/features/bases/styles/dashboard.module.css";
import panelClasses from "@/features/bases/styles/views.module.css";

interface DashboardViewProps {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  onOpenRecord: (rowId: string) => void;
}

const THEMES: Array<{ value: DashboardTheme; label: string; color: string }> = [
  { value: "peach", label: "Warm", color: "#ffeace" },
  { value: "gray", label: "Gray", color: "#f2f3f5" },
  { value: "blue", label: "Blue", color: "#e1eaff" },
  { value: "green", label: "Green", color: "#dff5dc" },
  { value: "plain", label: "White", color: "#ffffff" },
];

const isDateType = (type: BaseProperty["type"]) =>
  type === "date" || type === "createdTime" || type === "updatedTime";

/** One quick filter: the options or people of a field, or a date range. */
function QuickFilter({
  property,
  ctx,
  chosen,
  onChange,
}: {
  property: BaseProperty;
  ctx: BaseContext;
  chosen: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const isPeople = property.type === "person";

  if (isDateType(property.type)) {
    return (
      <div className={classes.quickFilter}>
        <span className={classes.quickLabel}>{property.name}</span>
        <Select
          size="xs"
          variant="unstyled"
          className={classes.quickSelect}
          placeholder={t("Please choose")}
          clearable
          value={chosen[0] ?? null}
          data={DATE_PRESETS.map((preset) => ({
            value: preset,
            label: t(DATE_PRESET_LABELS[preset]),
          }))}
          onChange={(value) => onChange(value ? [value] : [])}
        />
      </div>
    );
  }

  const options =
    property.type === "select" || property.type === "multiSelect"
      ? getChoices(property.typeOptions).map((choice) => ({
          key: choice.id,
          label: choice.name,
        }))
      : ctx.users.map((user) => ({
          key: user.id,
          label: userLabel(user) || user.email || user.id,
        }));

  const toggle = (key: string) =>
    onChange(
      chosen.includes(key)
        ? chosen.filter((entry) => entry !== key)
        : [...chosen, key],
    );

  return (
    <div className={classes.quickFilter}>
      <span className={classes.quickLabel}>{property.name}</span>
      <div className={classes.quickChips}>
        <button
          type="button"
          className={classes.quickChip}
          data-selected={!chosen.length || undefined}
          onClick={() => onChange([])}
        >
          {isPeople && (
            <span
              className={classes.quickAvatar}
              style={{ backgroundColor: "#ff9a3c" }}
            >
              {t("All")}
            </span>
          )}
          {t("All")}
        </button>
        {options.map((option) => (
          <button
            type="button"
            key={option.key}
            className={classes.quickChip}
            data-selected={chosen.includes(option.key) || undefined}
            onClick={() => toggle(option.key)}
          >
            {isPeople && (
              <span
                className={classes.quickAvatar}
                style={{ backgroundColor: userColor(option.key) }}
              >
                {userInitials(option.label)}
              </span>
            )}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What a widget shows and how wide it is. */
function WidgetSettings({
  widget,
  properties,
  onChange,
}: {
  widget: DashboardWidget;
  properties: BaseProperty[];
  onChange: (patch: Partial<DashboardWidget>) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(widget.title);
  const first = useRef(true);

  useEffect(() => setTitle(widget.title), [widget.title]);

  // The title is saved a moment after the last key, not at every key.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = window.setTimeout(() => onChange({ title }), 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  const options = properties.map((property) => ({
    value: property.id,
    label: property.name,
  }));
  const dateOptions = properties
    .filter((property) => isDateType(property.type))
    .map((property) => ({ value: property.id, label: property.name }));

  return (
    <div className={panelClasses.panel}>
      <TextInput
        size="xs"
        label={t("Title")}
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
      />

      {widget.type === "stat" ? (
        <>
          <Select
            size="xs"
            label={t("Counts")}
            comboboxProps={{ withinPortal: false }}
            allowDeselect={false}
            data={[
              { value: "count", label: t("Total records") },
              { value: "overdue", label: t("Overdue records") },
            ]}
            value={widget.mode ?? "count"}
            onChange={(value) =>
              value && onChange({ mode: value as "count" | "overdue" })
            }
          />
          {widget.mode === "overdue" && (
            <Select
              size="xs"
              label={t("Date field")}
              comboboxProps={{ withinPortal: false }}
              data={dateOptions}
              placeholder={t("Choose a date field")}
              value={widget.field ?? null}
              onChange={(value) => value && onChange({ field: value })}
            />
          )}
        </>
      ) : (
        <Select
          size="xs"
          label={t("Group by")}
          comboboxProps={{ withinPortal: false }}
          allowDeselect={false}
          data={options}
          value={widget.field ?? null}
          onChange={(value) => value && onChange({ field: value })}
        />
      )}

      {WIDGET_USES_SERIES.includes(widget.type) && (
        <Select
          size="xs"
          label={t("Series")}
          comboboxProps={{ withinPortal: false }}
          allowDeselect={false}
          data={options}
          value={widget.seriesField ?? null}
          onChange={(value) => value && onChange({ seriesField: value })}
        />
      )}

      <div className={panelClasses.panelLabel}>{t("Width")}</div>
      <SegmentedControl
        size="xs"
        data={[
          { value: "1", label: t("1/4") },
          { value: "2", label: t("1/2") },
          { value: "4", label: t("Full width") },
        ]}
        value={String(widget.span ?? WIDGET_SPANS[widget.type])}
        onChange={(value) =>
          onChange({ span: Number(value) as 1 | 2 | 4 })
        }
      />
    </div>
  );
}

/** A card of the dashboard: its title, its tools and what it shows. */
function WidgetCard({
  widget,
  index,
  total,
  editable,
  properties,
  onChange,
  onMove,
  onRemove,
  children,
}: {
  widget: DashboardWidget;
  index: number;
  total: number;
  editable: boolean;
  properties: BaseProperty[];
  onChange: (patch: Partial<DashboardWidget>) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  // A number and a countdown carry their own title.
  const bare = widget.type === "stat" || widget.type === "countdown";

  return (
    <section
      className={classes.card}
      data-span={widget.span ?? WIDGET_SPANS[widget.type]}
      data-bare={bare || undefined}
    >
      {!bare && (
        <div className={classes.cardHeader}>
          <span className={classes.cardTitle}>{widget.title}</span>
        </div>
      )}

      {editable && (
        <div className={classes.cardTools}>
          <Popover
            position="bottom-end"
            withinPortal
            shadow="md"
            radius="md"
            width={280}
            offset={4}
          >
            <Popover.Target>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={t("Widget settings")}
              >
                <IconSettings size={16} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              <WidgetSettings
                widget={widget}
                properties={properties}
                onChange={onChange}
              />
            </Popover.Dropdown>
          </Popover>
          <Menu position="bottom-end" withinPortal shadow="md" radius="md">
            <Menu.Target>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={t("More")}
              >
                <IconDots size={16} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<IconArrowUp size={15} />}
                disabled={index === 0}
                onClick={() => onMove(-1)}
              >
                {t("Move up")}
              </Menu.Item>
              <Menu.Item
                leftSection={<IconArrowDown size={15} />}
                disabled={index === total - 1}
                onClick={() => onMove(1)}
              >
                {t("Move down")}
              </Menu.Item>
              <Menu.Item
                leftSection={<IconTrash size={15} />}
                color="red"
                onClick={onRemove}
              >
                {t("Delete")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </div>
      )}

      <div
        className={classes.cardBody}
        data-board={widget.type === "kanban" || undefined}
      >
        {children}
      </div>
    </section>
  );
}

export default function DashboardView({
  properties,
  rows,
  view,
  editable,
  mutations,
  ctx,
  onOpenRecord,
}: DashboardViewProps) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const config: DashboardConfig = view.config.dashboard ?? {};
  const rootRef = useRef<HTMLDivElement>(null);

  // What the quick filters at the top have chosen, by field.
  const [quick, setQuick] = useState<Record<string, string[]>>({});
  const [presenting, setPresenting] = useState(false);

  const fallback = useMemo(
    () => defaultWidgets(properties, t),
    [properties, t],
  );
  const widgets = config.widgets ?? fallback;
  const filterFields = config.filterFields ?? defaultFilterFields(properties);

  // A new dashboard is given its first widgets once.
  useEffect(() => {
    if (!editable || view.config.dashboard?.widgets) return;
    void mutations.patchView(view.id, {
      config: {
        ...view.config,
        dashboard: {
          ...config,
          widgets: fallback,
          filterFields: config.filterFields ?? defaultFilterFields(properties),
        },
      },
    });
  }, [editable, view, config, fallback, properties, mutations]);

  const patchConfig = (patch: Partial<DashboardConfig>) => {
    void mutations.patchView(view.id, {
      config: {
        ...view.config,
        dashboard: { ...config, ...patch },
      },
    });
  };

  const setWidget = (id: string, patch: Partial<DashboardWidget>) =>
    patchConfig({
      widgets: widgets.map((widget) =>
        widget.id === id ? { ...widget, ...patch } : widget,
      ),
    });

  const moveWidget = (index: number, by: number) => {
    const next = [...widgets];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved);
    patchConfig({ widgets: next });
  };

  const shown = useMemo(() => {
    const active = filterFields
      .map((id) => ({
        property: properties.find((property) => property.id === id),
        chosen: quick[id] ?? [],
      }))
      .filter(
        (entry): entry is { property: BaseProperty; chosen: string[] } =>
          !!entry.property && entry.chosen.length > 0,
      );
    if (!active.length) return rows;
    const today = new Date();
    return rows.filter((row) =>
      active.every((entry) =>
        matchesQuickFilter(row, entry.property, entry.chosen, ctx, today),
      ),
    );
  }, [rows, filterFields, quick, properties, ctx]);

  const exitPresent = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  const togglePresent = () => {
    if (presenting) {
      exitPresent();
      return;
    }
    setPresenting(true);
    // Where the browser refuses full screen, the dashboard still fills the
    // window; Escape leaves it.
    void rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  useEffect(() => {
    if (!presenting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") exitPresent();
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [presenting, exitPresent]);

  const renderWidget = (widget: DashboardWidget) => {
    const props: WidgetProps = { widget, rows: shown, properties, ctx, dark };
    switch (widget.type) {
      case "stat":
        return <StatWidget {...props} />;
      case "countdown":
        return <CountdownWidget {...props} />;
      case "stackedBars":
        return <StackedBarsWidget {...props} />;
      case "heatmap":
        return <HeatmapWidget {...props} />;
      case "sankey":
        return <SankeyWidget {...props} />;
      case "stackedColumns":
        return <StackedColumnsWidget {...props} />;
      case "ranking":
        return <RankingWidget {...props} />;
      case "funnel":
        return <FunnelWidget {...props} />;
      case "kanban":
        return (
          <KanbanView
            properties={properties}
            rows={shown}
            view={{
              ...view,
              config: {
                ...view.config,
                kanban: { ...view.config.kanban, groupBy: widget.field },
              },
            }}
            editable={editable}
            mutations={mutations}
            ctx={ctx}
            onOpenRecord={onOpenRecord}
          />
        );
    }
  };

  const quickProperties = filterFields
    .map((id) => properties.find((property) => property.id === id))
    .filter((property): property is BaseProperty => !!property);

  return (
    <div
      ref={rootRef}
      className={classes.dashboard}
      data-theme={config.theme ?? "peach"}
      data-presenting={presenting || undefined}
    >
      <div className={classes.header}>
        <IconLayoutDashboard size={20} stroke={1.75} />
        <span className={classes.headerTitle}>{view.name}</span>

        {editable && !presenting && (
          <>
            <Menu position="bottom-start" withinPortal shadow="md" radius="md">
              <Menu.Target>
                <button type="button" className={classes.headerButton}>
                  <IconPlus size={16} stroke={1.75} />
                  {t("Add widget")}
                </button>
              </Menu.Target>
              <Menu.Dropdown>
                {WIDGET_TYPES.map((type: DashboardWidgetType) => (
                  <Menu.Item
                    key={type}
                    onClick={() =>
                      patchConfig({
                        widgets: [...widgets, makeWidget(type, properties, t)],
                      })
                    }
                  >
                    {t(WIDGET_LABELS[type])}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>

            <div className={classes.headerFilter}>
              <FilterPanel
                view={view}
                properties={properties}
                mutations={mutations}
                ctx={ctx}
              />
            </div>

            <Menu position="bottom-start" withinPortal shadow="md" radius="md">
              <Menu.Target>
                <button type="button" className={classes.headerButton}>
                  <IconPalette size={16} stroke={1.75} />
                  {t("Theme")}
                </button>
              </Menu.Target>
              <Menu.Dropdown>
                {THEMES.map((theme) => (
                  <Menu.Item
                    key={theme.value}
                    leftSection={
                      <span
                        className={classes.themeDot}
                        style={{ backgroundColor: theme.color }}
                      />
                    }
                    onClick={() => patchConfig({ theme: theme.value })}
                  >
                    {t(theme.label)}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </>
        )}

        <span className={classes.headerSpacer} />

        <button
          type="button"
          className={classes.presentButton}
          onClick={togglePresent}
        >
          {presenting ? (
            <IconMinimize size={16} stroke={1.75} />
          ) : (
            <IconMaximize size={16} stroke={1.75} />
          )}
          {presenting ? t("Exit presentation") : t("Present")}
        </button>
      </div>

      {quickProperties.length > 0 && !presenting && (
        <div className={classes.filterRow}>
          {quickProperties.map((property) => (
            <QuickFilter
              key={property.id}
              property={property}
              ctx={ctx}
              chosen={quick[property.id] ?? []}
              onChange={(chosen) =>
                setQuick((current) => ({ ...current, [property.id]: chosen }))
              }
            />
          ))}
        </div>
      )}

      {widgets.length === 0 ? (
        <div className={classes.empty}>{t("This dashboard has no widgets")}</div>
      ) : (
        <div className={classes.grid}>
          {widgets.map((widget, index) => (
            <WidgetCard
              key={widget.id}
              widget={widget}
              index={index}
              total={widgets.length}
              editable={editable && !presenting}
              properties={properties}
              onChange={(patch) => setWidget(widget.id, patch)}
              onMove={(by) => moveWidget(index, by)}
              onRemove={() =>
                patchConfig({
                  widgets: widgets.filter((entry) => entry.id !== widget.id),
                })
              }
            >
              {renderWidget(widget)}
            </WidgetCard>
          ))}
        </div>
      )}
    </div>
  );
}
