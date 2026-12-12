import { useEffect, useState, type RefObject } from "react";
import { Popover, Select } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type {
  BaseProperty,
  BaseRow,
  StatisticKind,
} from "@/features/bases/types";
import {
  computeStatistic,
  STATISTIC_LABELS,
  STATISTICS,
} from "@/features/bases/utils/view-engine";
import type { BaseContext } from "@/features/bases/utils/cells";
import classes from "@/features/bases/styles/base.module.css";

const NONE = "__none__";

interface SummaryCellProps {
  property: BaseProperty;
  rows: BaseRow[];
  ctx: BaseContext;
  kind: StatisticKind | undefined;
  left: number;
  width: number;
  editable: boolean;
  onChange: (kind: StatisticKind | undefined) => void;
}

/** One field's summary, under its column. A click picks what it summarizes. */
function SummaryCell({
  property,
  rows,
  ctx,
  kind,
  left,
  width,
  editable,
  onChange,
}: SummaryCellProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);

  const cell = (
    <button
      type="button"
      className={classes.summaryCell}
      style={{ left, width }}
      disabled={!editable}
      aria-label={t("Statistics")}
      onClick={() => setOpened(true)}
    >
      {kind && (
        <>
          <span className={classes.summaryKind}>{t(STATISTIC_LABELS[kind])}</span>
          <span className={classes.summaryValue}>
            {computeStatistic(property, rows, kind, ctx) || "—"}
          </span>
        </>
      )}
    </button>
  );

  if (!editable) return cell;

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="top-start"
      withinPortal
      shadow="md"
      radius="md"
      width={200}
    >
      <Popover.Target>{cell}</Popover.Target>
      <Popover.Dropdown>
        <Select
          comboboxProps={{ withinPortal: false }}
          size="xs"
          label={property.name}
          allowDeselect={false}
          data={[
            { value: NONE, label: t("None") },
            ...STATISTICS[property.type].map((entry) => ({
              value: entry,
              label: t(STATISTIC_LABELS[entry]),
            })),
          ]}
          value={kind ?? NONE}
          onChange={(value) => {
            if (!value) return;
            onChange(value === NONE ? undefined : (value as StatisticKind));
            setOpened(false);
          }}
        />
      </Popover.Dropdown>
    </Popover>
  );
}

interface Cell {
  property: BaseProperty;
  left: number;
  width: number;
}

interface SummaryRowProps {
  /** The element the grid fills; the row is laid out in its coordinates. */
  wrapperRef: RefObject<HTMLDivElement | null>;
  /** The fields shown, in the grid's column order. */
  properties: BaseProperty[];
  /** The width of each field's column, in the same order. */
  widths: number[];
  /** The width of the column with the row numbers. */
  markerWidth: number;
  /** How many columns stay in place when the grid scrolls sideways. */
  freezeColumns: number;
  rows: BaseRow[];
  /** What a formula needs to read the records. */
  ctx: BaseContext;
  statistics: Record<string, StatisticKind>;
  /**
   * The first column in view when the grid is scrolled sideways, and how
   * far it is shifted; null until the grid has reported it.
   */
  region: { x: number; tx: number } | null;
  editable: boolean;
  onChange: (next: Record<string, StatisticKind>) => void;
}

/**
 * The row under the grid with each field's summary, in its column. It is
 * drawn outside the grid's canvas and placed with the grid's own column
 * widths and scroll position, so it lines up with the columns as they
 * scroll and resize.
 */
export default function SummaryRow({
  wrapperRef,
  properties,
  widths,
  markerWidth,
  freezeColumns,
  rows,
  ctx,
  statistics,
  region,
  editable,
  onChange,
}: SummaryRowProps) {
  // The row is laid out again when the grid's box changes.
  const [size, setSize] = useState(0);
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setSize(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [wrapperRef]);

  const wrapper = wrapperRef.current;
  if (!wrapper || !region) return <div className={classes.summaryRow} />;

  const visibleWidth = wrapper.clientWidth || size;
  const frozen = widths.slice(0, freezeColumns).reduce((sum, w) => sum + w, 0);
  const scrolled =
    widths.slice(freezeColumns, region.x).reduce((sum, w) => sum + w, 0) -
    region.tx;

  const frozenCells: Cell[] = [];
  const scrolledCells: Cell[] = [];
  let x = markerWidth;
  properties.forEach((property, index) => {
    const width = widths[index] ?? 0;
    const isFrozen = index < freezeColumns;
    const left = isFrozen ? x : x - scrolled;
    x += width;
    if (!Number.isFinite(left) || !Number.isFinite(width)) return;
    if (!isFrozen && (left + width <= 0 || left >= visibleWidth)) return;
    (isFrozen ? frozenCells : scrolledCells).push({ property, left, width });
  });

  const cell = ({ property, left, width }: Cell) => (
    <SummaryCell
      key={property.id}
      property={property}
      rows={rows}
      ctx={ctx}
      kind={statistics[property.id]}
      left={left}
      width={width}
      editable={editable}
      onChange={(kind) => {
        const next = { ...statistics };
        if (kind) next[property.id] = kind;
        else delete next[property.id];
        onChange(next);
      }}
    />
  );

  return (
    <div className={classes.summaryRow}>
      <div className={classes.summaryScrolled}>{scrolledCells.map(cell)}</div>
      {/* The columns that stay in place, over the ones that scroll under them. */}
      <div
        className={classes.summaryFrozen}
        style={{ width: markerWidth + frozen }}
      >
        {frozenCells.map(cell)}
      </div>
    </div>
  );
}
