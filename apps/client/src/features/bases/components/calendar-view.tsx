import { useMemo, useRef, useState } from "react";
import { Button, Menu, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconCalendarEvent,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  CalendarConfig,
} from "@/features/bases/types";
import type { BaseContext } from "@/features/bases/utils/cells";
import {
  addDays,
  addMonths,
  diffDays,
  endOfMonth,
  endOfWeek,
  formatDay,
  isSameDay,
  parseDay,
  startOfMonth,
  startOfWeek,
  today,
  valueForDay,
} from "@/features/bases/utils/date";
import { uniqueName } from "@/features/bases/utils/format";
import { ROW_DRAG_TYPE } from "@/features/bases/utils/embed-events";
import { recordTitle } from "@/features/bases/components/cell-display";
import {
  ToolbarButton,
  ToolbarIconButton,
} from "@/features/bases/components/toolbar-button";
import {
  ViewToolbarRightSlot,
  ViewToolbarSlot,
} from "@/features/bases/components/toolbar-slot";
import classes from "@/features/bases/styles/views.module.css";

interface CalendarEvent {
  row: BaseRow;
  start: Date | null;
  end: Date | null;
}

interface CalendarViewProps {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  onOpenRecord: (rowId: string) => void;
}

/** The records on the days of a month, by a date field. */
export default function CalendarView({
  properties,
  rows,
  view,
  editable,
  mutations,
  ctx,
  onOpenRecord,
}: CalendarViewProps) {
  const { t, i18n } = useTranslation();
  const config: CalendarConfig = view.config.calendar ?? {};
  const language = i18n.language || undefined;

  const dateProperties = useMemo(
    () => properties.filter((property) => property.type === "date"),
    [properties],
  );
  const dateField =
    dateProperties.find((property) => property.id === config.dateField) ??
    dateProperties[0];
  const endField =
    dateProperties.find(
      (property) =>
        property.id === config.endField && property.id !== dateField?.id,
    ) ?? null;
  const primary = properties.find((property) => property.isPrimary);

  // The month shown; null is the month of the first record, or this one.
  const [cursor, setCursor] = useState<Date | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const dragRowRef = useRef<string | null>(null);

  const events = useMemo<CalendarEvent[]>(() => {
    if (!dateField) return [];
    return rows.map((row) => {
      const start = parseDay(row.cells[dateField.id]);
      let end = endField ? (parseDay(row.cells[endField.id]) ?? start) : start;
      if (start && end && end < start) end = start;
      return { row, start, end: start ? end : null };
    });
  }, [rows, dateField, endField]);

  const month = useMemo(() => {
    if (cursor) return cursor;
    const first = events.find((event) => event.start)?.start;
    return startOfMonth(first ?? today());
  }, [cursor, events]);

  const weeks = useMemo(() => {
    const first = startOfWeek(startOfMonth(month));
    const last = endOfWeek(endOfMonth(month));
    const list: Date[][] = [];
    let week: Date[] = [];
    for (let day = first; day <= last; day = addDays(day, 1)) {
      week.push(day);
      if (week.length === 7) {
        list.push(week);
        week = [];
      }
    }
    return list;
  }, [month]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      if (!event.start || !event.end) continue;
      // A record that spans days is on each of them.
      for (let day = event.start; day <= event.end; day = addDays(day, 1)) {
        const key = formatDay(day);
        const list = map.get(key);
        if (list) list.push(event);
        else map.set(key, [event]);
      }
    }
    return map;
  }, [events]);

  const weekdays = useMemo(() => {
    const monday = startOfWeek(today());
    return Array.from({ length: 7 }, (_, index) =>
      addDays(monday, index).toLocaleDateString(language, { weekday: "short" }),
    );
  }, [language]);

  const patchConfig = (patch: CalendarConfig) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, calendar: { ...config, ...patch } },
    });
  };

  const addDateField = async () => {
    const created = await mutations.addProperty({
      name: uniqueName(
        t("Date"),
        properties.map((property) => property.name),
      ),
      type: "date",
      typeOptions: { includeTime: false },
    });
    if (created) patchConfig({ dateField: created.id });
  };

  if (!dateField) {
    return (
      <div className={classes.emptyState}>
        <Text size="sm" c="dimmed" maw={360} ta="center">
          {t("A calendar view places records on the days of a date field.")}
        </Text>
        {editable && (
          <Button size="xs" variant="light" onClick={() => void addDateField()}>
            {t("Create a date field")}
          </Button>
        )}
      </div>
    );
  }

  const unscheduled = events.filter((event) => !event.start);

  /** Moves a record to another day, with its span kept. */
  const moveEvent = (event: CalendarEvent, day: Date) => {
    if (!event.start) return;
    const delta = diffDays(day, event.start);
    const cells: Record<string, unknown> = {
      [dateField.id]: valueForDay(dateField, event.row.cells[dateField.id], day),
    };
    if (endField && event.end) {
      cells[endField.id] = valueForDay(
        endField,
        event.row.cells[endField.id],
        addDays(event.end, delta),
      );
    }
    void mutations.updateCells([{ rowId: event.row.id, cells }]);
  };

  const addOn = (day: Date) => {
    void mutations.addRow({ cells: { [dateField.id]: formatDay(day) } });
  };

  return (
    <div className={classes.calendar}>
      <ViewToolbarSlot>
        <Menu position="bottom-start" withinPortal shadow="md" radius="md">
          <Menu.Target>
            <ToolbarButton
              icon={IconCalendarEvent}
              label={t("Date field: {{field}}", { field: dateField.name })}
            />
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>{t("Date")}</Menu.Label>
            {dateProperties.map((property) => (
              <Menu.Item
                key={property.id}
                rightSection={
                  property.id === dateField.id ? (
                    <span aria-hidden>✓</span>
                  ) : undefined
                }
                onClick={() => patchConfig({ dateField: property.id })}
              >
                {property.name}
              </Menu.Item>
            ))}
            {dateProperties.length > 1 && (
              <>
                <Menu.Divider />
                <Menu.Label>{t("End date")}</Menu.Label>
                <Menu.Item
                  rightSection={!endField ? <span aria-hidden>✓</span> : undefined}
                  onClick={() => patchConfig({ endField: undefined })}
                >
                  {t("None")}
                </Menu.Item>
                {dateProperties
                  .filter((property) => property.id !== dateField.id)
                  .map((property) => (
                    <Menu.Item
                      key={property.id}
                      rightSection={
                        property.id === endField?.id ? (
                          <span aria-hidden>✓</span>
                        ) : undefined
                      }
                      onClick={() => patchConfig({ endField: property.id })}
                    >
                      {property.name}
                    </Menu.Item>
                  ))}
              </>
            )}
          </Menu.Dropdown>
        </Menu>
      </ViewToolbarSlot>

      <ViewToolbarRightSlot>
        <ToolbarIconButton
          icon={IconChevronLeft}
          aria-label={t("Previous month")}
          onClick={() => setCursor(addMonths(month, -1))}
        />
        <Text className={classes.calendarTitle}>
          {month.toLocaleDateString(language, {
            year: "numeric",
            month: "long",
          })}
        </Text>
        <ToolbarIconButton
          icon={IconChevronRight}
          aria-label={t("Next month")}
          onClick={() => setCursor(addMonths(month, 1))}
        />
        <button
          type="button"
          className={classes.viewTextButton}
          onClick={() => setCursor(startOfMonth(today()))}
        >
          {t("Today")}
        </button>
      </ViewToolbarRightSlot>

      <div className={classes.calendarBody}>
        <div className={classes.calendarGrid}>
          <div className={classes.calendarWeekdays}>
            {weekdays.map((label) => (
              <div className={classes.calendarWeekday} key={label}>
                {label}
              </div>
            ))}
          </div>
          <div className={classes.calendarWeeks}>
            {weeks.map((week) => (
              <div className={classes.calendarWeek} key={formatDay(week[0])}>
                {week.map((day) => {
                  const key = formatDay(day);
                  const list = byDay.get(key) ?? [];
                  return (
                    <div
                      className={classes.calendarDay}
                      key={key}
                      data-outside={
                        day.getMonth() !== month.getMonth() || undefined
                      }
                      data-today={isSameDay(day, today()) || undefined}
                      data-drop={dropKey === key || undefined}
                      onClick={(event) => {
                        // A click on the day itself, not on a record, adds one.
                        if (editable && event.target === event.currentTarget) {
                          addOn(day);
                        }
                      }}
                      onDragOver={(event) => {
                        if (!editable || !dragRowRef.current) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        if (dropKey !== key) setDropKey(key);
                      }}
                      onDragLeave={(event) => {
                        if (
                          !event.currentTarget.contains(
                            event.relatedTarget as Node,
                          )
                        ) {
                          setDropKey((current) => (current === key ? null : current));
                        }
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const rowId = dragRowRef.current;
                        dragRowRef.current = null;
                        setDropKey(null);
                        const event_ = events.find(
                          (entry) => entry.row.id === rowId,
                        );
                        if (editable && event_) moveEvent(event_, day);
                      }}
                    >
                      <div className={classes.calendarDayNumber}>
                        {day.getDate()}
                      </div>
                      <div className={classes.calendarEvents}>
                        {list.map((event) => (
                          <button
                            type="button"
                            key={event.row.id}
                            className={classes.calendarEvent}
                            data-calendar-event
                            data-start={
                              (event.start && isSameDay(event.start, day)) ||
                              undefined
                            }
                            data-end={
                              (event.end && isSameDay(event.end, day)) ||
                              undefined
                            }
                            draggable={editable}
                            onDragStart={(dragEvent) => {
                              dragRowRef.current = event.row.id;
                              dragEvent.dataTransfer.effectAllowed = "move";
                              dragEvent.dataTransfer.setData(
                                ROW_DRAG_TYPE,
                                event.row.id,
                              );
                              dragEvent.dataTransfer.setData(
                                "text/plain",
                                event.row.id,
                              );
                            }}
                            onDragEnd={() => {
                              dragRowRef.current = null;
                              setDropKey(null);
                            }}
                            onClick={(clickEvent) => {
                              clickEvent.stopPropagation();
                              onOpenRecord(event.row.id);
                            }}
                          >
                            {recordTitle(event.row, primary, t("Untitled"), ctx)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className={classes.calendarSide}>
          <Text size="xs" fw={500} c="dimmed" mb={6}>
            {t("No date")} · {unscheduled.length}
          </Text>
          {unscheduled.map((event) => (
            <button
              type="button"
              key={event.row.id}
              className={classes.calendarEvent}
              data-calendar-event
              onClick={() => onOpenRecord(event.row.id)}
            >
              {recordTitle(event.row, primary, t("Untitled"), ctx)}
            </button>
          ))}
          {!unscheduled.length && (
            <Text size="xs" c="dimmed">
              {t("Every record has a date.")}
            </Text>
          )}
        </div>
      </div>
    </div>
  );
}
