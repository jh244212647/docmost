import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Menu,
  Popover,
  Select,
  Text,
  Tooltip,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  GanttConfig,
  GanttScale,
} from "@/features/bases/types";
import { getChoicePalette, getChoices } from "@/features/bases/utils/colors";
import {
  addDays,
  addMonths,
  diffDays,
  endOfMonth,
  formatDay,
  isSameDay,
  isWeekend,
  parseDay,
  startOfMonth,
  startOfWeek,
  today,
  valueForDay,
} from "@/features/bases/utils/date";
import { uniqueName } from "@/features/bases/utils/format";
import { IconRuler, IconSettings } from "@tabler/icons-react";
import { recordTitle } from "@/features/bases/components/cell-display";
import { ToolbarButton } from "@/features/bases/components/toolbar-button";
import {
  ViewToolbarRightSlot,
  ViewToolbarSlot,
} from "@/features/bases/components/toolbar-slot";
import classes from "@/features/bases/styles/views.module.css";

const ROW_HEIGHT = 38;
const LABEL_WIDTH = 220;
const HEADER_HEIGHT = 50;
const DAY_WIDTH = 40;
const WEEK_WIDTH = 168;
const MONTH_WIDTH = 190;
/** How far a bar must be pulled before it counts as a drag, not a click. */
const DRAG_THRESHOLD = 3;

const SCALES: Array<{ value: GanttScale; label: string }> = [
  { value: "day", label: "By day" },
  { value: "week", label: "By week" },
  { value: "month", label: "By month" },
];

interface Schedule {
  row: BaseRow;
  start: Date | null;
  end: Date | null;
}

type DragMode = "move" | "start" | "end";

interface BarProps {
  start: Date;
  end: Date;
  top: number;
  color: string;
  textColor: string;
  label: string;
  editable: boolean;
  /** Pixels per day, for turning a pull into whole days. */
  unitWidth: number;
  xOf: (date: Date) => number;
  widthOf: (start: Date, end: Date) => number;
  onCommit: (start: Date, end: Date) => void;
  onOpen: () => void;
  /** The bar has a handle that starts a dependency line. */
  linkable?: boolean;
  /** The line being drawn is over this bar. */
  linkTarget?: boolean;
  onLinkStart?: () => void;
}

function GanttBar({
  start,
  end,
  top,
  color,
  textColor,
  label,
  editable,
  unitWidth,
  xOf,
  widthOf,
  onCommit,
  onOpen,
  linkable = false,
  linkTarget = false,
  onLinkStart,
}: BarProps) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState<{
    mode: DragMode;
    startX: number;
    start: Date;
    end: Date;
  } | null>(null);
  const [preview, setPreview] = useState<{ start: Date; end: Date } | null>(null);
  const moved = useRef(false);

  const shown = preview ?? { start, end };
  const range = `${formatDay(shown.start)} → ${formatDay(shown.end)}`;
  const left = xOf(shown.start);
  const width = widthOf(shown.start, shown.end);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [outside, setOutside] = useState(false);
  const [hover, setHover] = useState(false);
  // The link handle sits just outside the bar. The pointer leaves the bar
  // before it reaches the handle, so the handle stays a moment longer.
  const leaveTimer = useRef<number | undefined>(undefined);
  const enter = () => {
    window.clearTimeout(leaveTimer.current);
    setHover(true);
  };
  const leave = () => {
    leaveTimer.current = window.setTimeout(() => setHover(false), 250);
  };
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);
  // A title that does not fit its bar is shown beside the bar, not cut off.
  useLayoutEffect(() => {
    const element = labelRef.current;
    if (element) setOutside(element.scrollWidth > element.clientWidth + 0.5);
  }, [label, width]);

  const begin = (mode: DragMode) => (event: React.PointerEvent<HTMLElement>) => {
    if (!editable || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    moved.current = false;
    setDrag({ mode, startX: event.clientX, start, end });
    setPreview({ start, end });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    if (Math.abs(dx) > DRAG_THRESHOLD) moved.current = true;
    const delta = Math.round(dx / unitWidth);
    let nextStart = drag.start;
    let nextEnd = drag.end;
    if (drag.mode === "move") {
      nextStart = addDays(drag.start, delta);
      nextEnd = addDays(drag.end, delta);
    } else if (drag.mode === "start") {
      nextStart = addDays(drag.start, delta);
      if (nextStart > nextEnd) nextStart = nextEnd;
    } else {
      nextEnd = addDays(drag.end, delta);
      if (nextEnd < nextStart) nextEnd = nextStart;
    }
    setPreview({ start: nextStart, end: nextEnd });
  };

  const finish = () => {
    if (!drag) return;
    const result = preview;
    setDrag(null);
    setPreview(null);
    if (
      result &&
      (!isSameDay(result.start, drag.start) || !isSameDay(result.end, drag.end))
    ) {
      onCommit(result.start, result.end);
    }
  };

  return (
    <>
      <Tooltip
        label={`${label} · ${range}`}
        opened={drag ? false : undefined}
        openDelay={400}
        withArrow
      >
        <div
          className={classes.ganttBar}
          data-timeline-bar
          data-dragging={drag?.mode}
          data-link-target={linkTarget || undefined}
          style={{
            top,
            left,
            width,
            backgroundColor: color,
            color: textColor,
          }}
          onPointerDown={begin("move")}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClick={() => {
            if (!moved.current) onOpen();
          }}
        >
          {editable && (
            <span
              className={classes.ganttHandle}
              data-timeline-resize
              data-edge="start"
              aria-label={t("Change start date")}
              onPointerDown={begin("start")}
            />
          )}
          <span
            ref={labelRef}
            className={classes.ganttBarLabel}
            data-outside={outside || undefined}
          >
            {label}
          </span>
          {editable && (
            <span
              className={classes.ganttHandle}
              data-timeline-resize
              data-edge="end"
              aria-label={t("Change end date")}
              onPointerDown={begin("end")}
            />
          )}
        </div>
      </Tooltip>
      {linkable && (hover || linkTarget) && (
        <span
          className={classes.ganttLinkHandle}
          data-timeline-link
          aria-label={t("Link to another record")}
          style={{ top: top + 5, left: left + width + 2 }}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onPointerDown={(event) => {
            // A line is drawn from here; the bar itself is not moved.
            event.preventDefault();
            event.stopPropagation();
            onLinkStart?.();
          }}
        />
      )}
      {outside && (
        <button
          type="button"
          className={classes.ganttBarBeside}
          style={{ top, left: left + width + (linkable ? 18 : 8) }}
          onClick={onOpen}
        >
          {label}
        </button>
      )}
    </>
  );
}

/** The ids in a relation cell. */
function asIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === "string");
  }
  return typeof value === "string" && value ? [value] : [];
}

export default function GanttView({
  properties,
  rows,
  view,
  editable,
  mutations,
  onOpenRecord,
}: {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  onOpenRecord: (rowId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const config: GanttConfig = view.config.gantt ?? {};
  const bodyRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  // The dependency line being drawn from a bar, in the rows' coordinates.
  const [linking, setLinking] = useState<{ from: string; x: number; y: number } | null>(
    null,
  );
  const [linkTarget, setLinkTarget] = useState<string | null>(null);

  const dateProperties = useMemo(
    () => properties.filter((property) => property.type === "date"),
    [properties],
  );
  const selectProperties = useMemo(
    () => properties.filter((property) => property.type === "select"),
    [properties],
  );
  const startField =
    dateProperties.find((property) => property.id === config.startField) ??
    dateProperties[0];
  const endField =
    dateProperties.find((property) => property.id === config.endField) ??
    startField;
  const colorField =
    selectProperties.find((property) => property.id === config.colorField) ??
    null;
  const scale: GanttScale = config.scale ?? "day";
  const primary = properties.find((property) => property.isPrimary);

  // Predecessors are a relation to records of this same base.
  const relationProperties = useMemo(
    () =>
      properties.filter(
        (property) =>
          property.type === "relation" &&
          property.typeOptions?.baseId === view.pageId,
      ),
    [properties, view.pageId],
  );
  const dependencyField =
    relationProperties.find((property) => property.id === config.dependencyField) ??
    null;

  const patchConfig = (patch: GanttConfig) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, gantt: { ...config, ...patch } },
    });
  };

  const schedules = useMemo<Schedule[]>(() => {
    if (!startField || !endField) return [];
    return rows.map((row) => {
      const start = parseDay(row.cells[startField.id]);
      let end = parseDay(row.cells[endField.id]) ?? start;
      if (start && end && end < start) end = start;
      return { row, start, end: start ? end : null };
    });
  }, [rows, startField, endField]);

  /** The records that depend on each record. */
  const successors = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!dependencyField) return map;
    for (const schedule of schedules) {
      for (const id of asIds(schedule.row.cells[dependencyField.id])) {
        const list = map.get(id);
        if (list) list.push(schedule.row.id);
        else map.set(id, [schedule.row.id]);
      }
    }
    return map;
  }, [schedules, dependencyField]);

  const range = useMemo(() => {
    const now = today();
    const starts = schedules
      .map((schedule) => schedule.start)
      .filter((date): date is Date => !!date);
    const ends = schedules
      .map((schedule) => schedule.end)
      .filter((date): date is Date => !!date);
    const earliest = starts.length
      ? new Date(Math.min(...starts.map((date) => date.getTime()), now.getTime()))
      : now;
    const latest = ends.length
      ? new Date(Math.max(...ends.map((date) => date.getTime()), now.getTime()))
      : now;

    const before = scale === "day" ? 7 : scale === "week" ? 14 : 30;
    const after = scale === "day" ? 21 : scale === "week" ? 42 : 120;
    let from = addDays(earliest, -before);
    let to = addDays(latest, after);
    if (scale === "month") {
      from = startOfMonth(from);
      to = endOfMonth(addMonths(to, 2));
    } else {
      from = startOfWeek(from);
      to = addDays(startOfWeek(to), 6);
    }
    // A bar years away must not turn the timeline into thousands of columns.
    const maxDays = scale === "day" ? 420 : scale === "week" ? 1260 : 3660;
    if (diffDays(to, from) > maxDays) to = addDays(from, maxDays);
    return { from, to, days: diffDays(to, from) + 1 };
  }, [schedules, scale]);

  const unitWidth = scale === "day" ? DAY_WIDTH : scale === "week" ? WEEK_WIDTH / 7 : MONTH_WIDTH / 30;
  const columnWidth = scale === "day" ? DAY_WIDTH : scale === "week" ? WEEK_WIDTH : MONTH_WIDTH;
  const totalWidth =
    scale === "month"
      ? ((range.to.getFullYear() - range.from.getFullYear()) * 12 +
          range.to.getMonth() -
          range.from.getMonth() +
          1) *
        MONTH_WIDTH
      : range.days * unitWidth;

  const xOf = (date: Date): number => {
    if (scale === "month") {
      const months =
        (date.getFullYear() - range.from.getFullYear()) * 12 +
        (date.getMonth() - range.from.getMonth());
      return (
        months * MONTH_WIDTH +
        ((date.getDate() - 1) / endOfMonth(date).getDate()) * MONTH_WIDTH
      );
    }
    return diffDays(date, range.from) * unitWidth;
  };

  const widthOf = (start: Date, end: Date): number =>
    Math.max(xOf(addDays(end, 1)) - xOf(start), 8);

  const dayAtX = (x: number): Date => {
    if (scale !== "month") {
      return addDays(range.from, Math.floor(x / unitWidth));
    }
    const months = Math.floor(x / MONTH_WIDTH);
    const monthStart = addMonths(range.from, months);
    const fraction = (x - months * MONTH_WIDTH) / MONTH_WIDTH;
    const day = Math.min(
      Math.max(1 + Math.floor(fraction * endOfMonth(monthStart).getDate()), 1),
      endOfMonth(monthStart).getDate(),
    );
    return new Date(monthStart.getFullYear(), monthStart.getMonth(), day);
  };

  const scrollToToday = () => {
    const body = bodyRef.current;
    if (!body) return;
    body.scrollLeft = Math.max(0, xOf(today()) - 160);
  };

  useEffect(() => {
    scrollToToday();
    // Brings the timeline back to today when the scale or the fields change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, startField?.id, endField?.id]);

  const header = useMemo(() => {
    const language = i18n.language || undefined;
    const top: Array<{ key: string; label: string; width: number }> = [];
    const bottom: Array<{
      key: string;
      label: string;
      sub?: string;
      width: number;
      today?: boolean;
      weekend?: boolean;
    }> = [];

    if (scale === "month") {
      let cursor = range.from;
      let year = "";
      let yearWidth = 0;
      while (cursor <= range.to) {
        const label = cursor.toLocaleDateString(language, { month: "short" });
        bottom.push({ key: formatDay(cursor), label, width: MONTH_WIDTH });
        const yearLabel = String(cursor.getFullYear());
        if (yearLabel === year) {
          yearWidth += MONTH_WIDTH;
          top[top.length - 1].width = yearWidth;
        } else {
          year = yearLabel;
          yearWidth = MONTH_WIDTH;
          top.push({ key: yearLabel, label: yearLabel, width: yearWidth });
        }
        cursor = addMonths(cursor, 1);
      }
      return { top, bottom };
    }

    let cursor = range.from;
    let month = "";
    let monthWidth = 0;
    while (cursor <= range.to) {
      const label = cursor.toLocaleDateString(language, {
        year: "numeric",
        month: "long",
      });
      const dayWidth = scale === "day" ? DAY_WIDTH : WEEK_WIDTH / 7;
      if (label === month) {
        monthWidth += dayWidth;
        top[top.length - 1].width = monthWidth;
      } else {
        month = label;
        monthWidth = dayWidth;
        top.push({ key: label, label, width: monthWidth });
      }
      cursor = addDays(cursor, 1);
    }

    if (scale === "day") {
      for (let i = 0; i < range.days; i += 1) {
        const day = addDays(range.from, i);
        bottom.push({
          key: formatDay(day),
          label: String(day.getDate()),
          sub: day.toLocaleDateString(language, { weekday: "short" }),
          width: DAY_WIDTH,
          today: isSameDay(day, today()),
          weekend: isWeekend(day),
        });
      }
    } else {
      for (let i = 0; i < range.days; i += 7) {
        const day = addDays(range.from, i);
        bottom.push({
          key: formatDay(day),
          label: `${day.getMonth() + 1}/${day.getDate()}`,
          width: WEEK_WIDTH,
          today: diffDays(today(), day) >= 0 && diffDays(today(), day) < 7,
        });
      }
    }
    return { top, bottom };
  }, [range, scale, i18n.language]);

  // The line being drawn follows the pointer and ends on the bar it is over.
  useEffect(() => {
    if (!linking) return;
    const onMove = (event: PointerEvent) => {
      const rect = rowsRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      setLinking((current) => (current ? { ...current, x, y } : null));
      const schedule = schedules[Math.floor(y / ROW_HEIGHT)];
      const over =
        schedule?.start &&
        schedule.end &&
        schedule.row.id !== linking.from &&
        x >= xOf(schedule.start) - 8 &&
        x <= xOf(schedule.start) + widthOf(schedule.start, schedule.end) + 8
          ? schedule.row.id
          : null;
      setLinkTarget(over);
    };
    const onUp = () => {
      if (linkTarget) addLink(linking.from, linkTarget);
      setLinking(null);
      setLinkTarget(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    // The geometry is rebuilt on every render; the listeners only need the
    // latest one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linking, linkTarget, schedules, dependencyField]);

  /** The dependency lines: from the end of a record to the start of the next. */
  const links = useMemo(() => {
    if (!dependencyField) return [];
    const placed = new Map(
      schedules.map((schedule, index) => [schedule.row.id, { schedule, index }]),
    );
    const list: Array<{ id: string; from: string; to: string; path: string }> = [];
    for (const schedule of schedules) {
      const successor = placed.get(schedule.row.id);
      if (!successor?.schedule.start || !successor.schedule.end) continue;
      for (const predecessorId of asIds(schedule.row.cells[dependencyField.id])) {
        const predecessor = placed.get(predecessorId);
        if (!predecessor?.schedule.start || !predecessor.schedule.end) continue;
        const { start, end } = predecessor.schedule;
        const x1 = xOf(start) + widthOf(start, end);
        const y1 = predecessor.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        const x2 = xOf(successor.schedule.start);
        const y2 = successor.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        let path: string;
        if (x2 - x1 >= 24) {
          // Straight on: out, along, and into the side of the next bar.
          const middle = x1 + 10;
          path = `M ${x1} ${y1} L ${middle} ${y1} L ${middle} ${y2} L ${x2 - 6} ${y2}`;
        } else {
          // The next bar starts before this one ends: go round between the rows.
          const between = y1 + (y2 > y1 ? 1 : -1) * (ROW_HEIGHT / 2);
          path = `M ${x1} ${y1} L ${x1 + 10} ${y1} L ${x1 + 10} ${between} L ${x2 - 16} ${between} L ${x2 - 16} ${y2} L ${x2 - 6} ${y2}`;
        }
        path += ` M ${x2 - 7} ${y2 - 4} L ${x2} ${y2} L ${x2 - 7} ${y2 + 4}`;
        list.push({
          id: `${predecessorId}->${schedule.row.id}`,
          from: predecessorId,
          to: schedule.row.id,
          path,
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedules, dependencyField, scale, range]);

  const linkSource = linking
    ? schedules.find((schedule) => schedule.row.id === linking.from)
    : undefined;

  const createDependencyField = async () => {
    const created = await mutations.addProperty({
      name: uniqueName(
        t("Predecessors"),
        properties.map((property) => property.name),
      ),
      type: "relation",
      typeOptions: { baseId: view.pageId, multiple: true, twoWay: false },
    });
    if (created) patchConfig({ dependencyField: created.id });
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
    if (created) patchConfig({ startField: created.id });
  };

  if (!startField || !endField) {
    return (
      <div className={classes.emptyState}>
        <Text size="sm" c="dimmed" maw={360} ta="center">
          {t("A gantt view places records on a timeline by their date fields.")}
        </Text>
        {editable && (
          <Button size="xs" variant="light" onClick={() => void addDateField()}>
            {t("Create a date field")}
          </Button>
        )}
      </div>
    );
  }

  const cellsFor = (row: BaseRow, start: Date, end: Date) => {
    const cells: Record<string, unknown> = {
      [startField.id]: valueForDay(startField, row.cells[startField.id], start),
    };
    if (endField.id !== startField.id) {
      cells[endField.id] = valueForDay(endField, row.cells[endField.id], end);
    }
    return cells;
  };

  const commit = (rowId: string, start: Date, end: Date) => {
    const row = rows.find((entry) => entry.id === rowId);
    if (!row) return;
    const patches = [{ rowId, cells: cellsFor(row, start, end) }];

    if (dependencyField && config.autoSchedule !== false) {
      // A record that depends on this one starts the day after it ends;
      // what it pushes in turn pushes what depends on it.
      const byId = new Map(schedules.map((schedule) => [schedule.row.id, schedule]));
      const done = new Set([rowId]);
      const queue: Array<{ id: string; end: Date }> = [{ id: rowId, end }];
      while (queue.length) {
        const current = queue.shift()!;
        for (const successorId of successors.get(current.id) ?? []) {
          if (done.has(successorId)) continue;
          done.add(successorId);
          const successor = byId.get(successorId);
          if (!successor?.start || !successor.end) continue;
          const nextStart = addDays(current.end, 1);
          if (successor.start >= nextStart) continue;
          const nextEnd = addDays(nextStart, diffDays(successor.end, successor.start));
          patches.push({
            rowId: successorId,
            cells: cellsFor(successor.row, nextStart, nextEnd),
          });
          queue.push({ id: successorId, end: nextEnd });
        }
      }
    }
    void mutations.updateCells(patches);
  };

  /** Whether `rowId` depends on `target`, directly or through others. */
  const dependsOn = (rowId: string, target: string): boolean => {
    if (!dependencyField) return false;
    const seen = new Set<string>();
    const queue = [rowId];
    while (queue.length) {
      const id = queue.shift()!;
      if (id === target) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      const schedule = schedules.find((entry) => entry.row.id === id);
      if (!schedule) continue;
      queue.push(...asIds(schedule.row.cells[dependencyField.id]));
    }
    return false;
  };

  /** Makes `to` depend on `from`, unless that would make a loop. */
  const addLink = (from: string, to: string) => {
    if (!dependencyField || from === to || dependsOn(from, to)) return;
    const row = rows.find((entry) => entry.id === to);
    if (!row) return;
    const ids = asIds(row.cells[dependencyField.id]);
    if (ids.includes(from)) return;
    void mutations.updateCell(to, dependencyField.id, [...ids, from]);
  };

  const removeLink = (from: string, to: string) => {
    if (!dependencyField) return;
    const row = rows.find((entry) => entry.id === to);
    if (!row) return;
    const ids = asIds(row.cells[dependencyField.id]).filter((id) => id !== from);
    void mutations.updateCell(to, dependencyField.id, ids.length ? ids : null);
  };

  /** A bar takes the colour of the record's option, blue when there is none. */
  const barPalette = (row: BaseRow): { bg: string; text: string } => {
    if (colorField) {
      const choice = getChoices(colorField.typeOptions).find(
        (entry) => entry.id === row.cells[colorField.id],
      );
      if (choice) return getChoicePalette(choice.color, dark);
    }
    return getChoicePalette("blue", dark);
  };

  const weekends: Date[] = [];
  if (scale === "day") {
    for (let i = 0; i < range.days; i += 1) {
      const day = addDays(range.from, i);
      if (isWeekend(day)) weekends.push(day);
    }
  }

  const todayX = xOf(today());
  const rowsStyle = {
    height: schedules.length * ROW_HEIGHT,
    "--row-h": `${ROW_HEIGHT}px`,
    "--unit": `${columnWidth}px`,
  } as React.CSSProperties;

  return (
    <div
      className={classes.gantt}
      style={{ "--label-w": `${LABEL_WIDTH}px` } as React.CSSProperties}
    >
      <ViewToolbarSlot>
        <Popover
          position="bottom-start"
          withinPortal
          shadow="md"
          radius="md"
          width={300}
          offset={4}
        >
          <Popover.Target>
            <ToolbarButton icon={IconSettings} label={t("Gantt settings")} />
          </Popover.Target>
          <Popover.Dropdown>
            <div className={classes.panel}>
              <Select
                size="xs"
                label={t("Start date")}
                comboboxProps={{ withinPortal: false }}
                allowDeselect={false}
                data={dateProperties.map((property) => ({
                  value: property.id,
                  label: property.name,
                }))}
                value={startField.id}
                onChange={(value) => value && patchConfig({ startField: value })}
              />
              <Select
                size="xs"
                label={t("End date")}
                comboboxProps={{ withinPortal: false }}
                allowDeselect={false}
                data={dateProperties.map((property) => ({
                  value: property.id,
                  label: property.name,
                }))}
                value={endField.id}
                onChange={(value) => value && patchConfig({ endField: value })}
              />
              {selectProperties.length > 0 && (
                <Select
                  size="xs"
                  label={t("Color by")}
                  comboboxProps={{ withinPortal: false }}
                  data={[
                  { value: "", label: t("None") },
                  ...selectProperties.map((property) => ({
                    value: property.id,
                    label: property.name,
                  })),
                ]}
                  value={config.colorField ?? ""}
                  onChange={(value) =>
                    patchConfig({ colorField: value || undefined })
                  }
                />
              )}
              {(relationProperties.length > 0 || editable) && (
                <>
                  {relationProperties.length > 0 ? (
                    <Select
                      size="xs"
                      label={t("Predecessors")}
                      comboboxProps={{ withinPortal: false }}
                      data={[
                  { value: "", label: t("None") },
                  ...relationProperties.map((property) => ({
                    value: property.id,
                    label: property.name,
                  })),
                ]}
                      value={dependencyField?.id ?? ""}
                      onChange={(value) =>
                        patchConfig({ dependencyField: value || undefined })
                      }
                    />
                  ) : (
                    <Button
                      size="xs"
                      variant="subtle"
                      color="gray"
                      onClick={() => void createDependencyField()}
                    >
                      {t("Create a dependency field")}
                    </Button>
                  )}
                  {dependencyField && (
                    <Checkbox
                      size="xs"
                      label={t("Move dependent records")}
                      checked={config.autoSchedule !== false}
                      onChange={(event) =>
                        patchConfig({ autoSchedule: event.currentTarget.checked })
                      }
                    />
                  )}
                </>
              )}
            </div>
          </Popover.Dropdown>
        </Popover>

        <Menu position="bottom-start" withinPortal shadow="md" radius="md">
          <Menu.Target>
            <ToolbarButton
              icon={IconRuler}
              label={t("Scale: {{scale}}", {
                scale: t(
                  SCALES.find((entry) => entry.value === scale)?.label ?? "Day",
                ),
              })}
            />
          </Menu.Target>
          <Menu.Dropdown>
            {SCALES.map((entry) => (
              <Menu.Item
                key={entry.value}
                rightSection={
                  entry.value === scale ? <span aria-hidden>✓</span> : undefined
                }
                onClick={() => patchConfig({ scale: entry.value })}
              >
                {t(entry.label)}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      </ViewToolbarSlot>

      <ViewToolbarRightSlot>
        <button
          type="button"
          className={classes.viewTextButton}
          onClick={scrollToToday}
        >
          {t("Today")}
        </button>
      </ViewToolbarRightSlot>

      <div className={classes.ganttBody} ref={bodyRef}>
        <div className={classes.ganttLabels} style={{ width: LABEL_WIDTH }}>
          <div
            className={classes.ganttLabelsHeader}
            style={{ height: HEADER_HEIGHT }}
          />
          {schedules.map((schedule) => (
            <button
              type="button"
              key={schedule.row.id}
              className={classes.ganttLabel}
              style={{ height: ROW_HEIGHT }}
              onClick={() => onOpenRecord(schedule.row.id)}
            >
              <span className={classes.ganttLabelText}>
                {recordTitle(schedule.row, primary, t("Untitled"))}
              </span>
              {!schedule.start && (
                <span className={classes.ganttUnscheduled}>{t("No date")}</span>
              )}
            </button>
          ))}
        </div>

        <div
          className={classes.ganttTimeline}
          style={{ width: totalWidth }}
        >
          <div className={classes.ganttHeader} style={{ height: HEADER_HEIGHT }}>
            <div className={classes.ganttHeaderRow}>
              {header.top.map((cell) => (
                <div
                  key={cell.key}
                  className={classes.ganttHeaderCell}
                  style={{ width: cell.width }}
                >
                  <span className={classes.ganttHeaderSticky}>{cell.label}</span>
                </div>
              ))}
            </div>
            <div className={classes.ganttHeaderRow}>
              {header.bottom.map((cell) => (
                <div
                  key={cell.key}
                  className={classes.ganttHeaderCell}
                  data-today={cell.today || undefined}
                  data-weekend={cell.weekend || undefined}
                  style={{ width: cell.width }}
                >
                  {cell.sub && <span className={classes.ganttHeaderSub}>{cell.sub}</span>}
                  {cell.label}
                </div>
              ))}
            </div>
          </div>

          <div
            className={classes.ganttRows}
            ref={rowsRef}
            style={rowsStyle}
            onClick={(event) => {
              if (!editable) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const index = Math.floor((event.clientY - rect.top) / ROW_HEIGHT);
              const schedule = schedules[index];
              if (!schedule || schedule.start) return;
              const day = dayAtX(event.clientX - rect.left);
              commit(schedule.row.id, day, day);
            }}
          >
            {weekends.map((day) => (
              <div
                key={formatDay(day)}
                className={classes.ganttWeekend}
                style={{ left: xOf(day), width: DAY_WIDTH }}
              />
            ))}
            {todayX >= 0 && todayX <= totalWidth && (
              <div className={classes.ganttToday} style={{ left: todayX }} />
            )}
            <svg
              className={classes.ganttLinks}
              width={totalWidth}
              height={schedules.length * ROW_HEIGHT}
            >
              {links.map((link) => (
                <g key={link.id}>
                  <path className={classes.ganttLink} d={link.path} />
                  {editable && (
                    <Tooltip
                      label={t("Click to remove the dependency")}
                      openDelay={400}
                      withArrow
                    >
                      <path
                        className={classes.ganttLinkHit}
                        data-dependency-arrow
                        d={link.path}
                        onClick={() => removeLink(link.from, link.to)}
                      />
                    </Tooltip>
                  )}
                </g>
              ))}
              {linking && linkSource?.start && linkSource.end && (
                <path
                  className={clsx(classes.ganttLink, classes.ganttLinkPreview)}
                  d={`M ${xOf(linkSource.start) + widthOf(linkSource.start, linkSource.end)} ${schedules.indexOf(linkSource) * ROW_HEIGHT + ROW_HEIGHT / 2} L ${linking.x} ${linking.y}`}
                />
              )}
            </svg>
            {schedules.map((schedule, index) =>
              schedule.start && schedule.end ? (
                <GanttBar
                  key={schedule.row.id}
                  start={schedule.start}
                  end={schedule.end}
                  top={index * ROW_HEIGHT + (ROW_HEIGHT - 22) / 2}
                  color={barPalette(schedule.row).bg}
                  textColor={barPalette(schedule.row).text}
                  label={recordTitle(schedule.row, primary, t("Untitled"))}
                  editable={editable}
                  unitWidth={unitWidth}
                  xOf={xOf}
                  widthOf={widthOf}
                  onCommit={(start, end) =>
                    commit(schedule.row.id, start, end)
                  }
                  onOpen={() => onOpenRecord(schedule.row.id)}
                  linkable={editable && !!dependencyField}
                  linkTarget={linkTarget === schedule.row.id}
                  onLinkStart={() => {
                    const rect = rowsRef.current?.getBoundingClientRect();
                    setLinking({
                      from: schedule.row.id,
                      x: rect ? rect.width / 2 : 0,
                      y: index * ROW_HEIGHT + ROW_HEIGHT / 2,
                    });
                    setLinkTarget(null);
                  }}
                />
              ) : null,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
