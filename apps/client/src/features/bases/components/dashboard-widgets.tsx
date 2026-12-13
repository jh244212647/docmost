import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  BaseProperty,
  BaseRow,
  DashboardWidget,
} from "@/features/bases/types";
import {
  cellValue,
  userColor,
  userInitials,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { getChoiceSolid, getChoiceSolidText } from "@/features/bases/utils/colors";
import {
  categoriesOf,
  countSeries,
  mixHex,
  niceAxis,
  SERIES_COLORS,
  seriesOf,
  type Category,
  type Series,
} from "@/features/bases/utils/dashboard";
import { formatDate } from "@/features/bases/utils/format";
import classes from "@/features/bases/styles/dashboard.module.css";

export interface WidgetProps {
  widget: DashboardWidget;
  rows: BaseRow[];
  properties: BaseProperty[];
  ctx: BaseContext;
  dark: boolean;
}

const byId = (properties: BaseProperty[], id: string | undefined) =>
  properties.find((property) => property.id === id);

const ticksOf = (top: number, step: number): number[] => {
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return ticks;
};

const clip = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

function Empty({ text }: { text: string }) {
  return <div className={classes.empty}>{text}</div>;
}

function Legend({ series }: { series: Series[] }) {
  return (
    <div className={classes.legend}>
      {series.map((entry) => (
        <span className={classes.legendItem} key={entry.key}>
          <span
            className={classes.legendDot}
            style={{ backgroundColor: entry.color }}
          />
          {entry.label}
        </span>
      ))}
    </div>
  );
}

/** The groups of the widget's field that have records. */
function useCategories(
  rows: BaseRow[],
  property: BaseProperty | undefined,
  ctx: BaseContext,
): Category[] {
  const { t } = useTranslation();
  return useMemo(
    () =>
      property ? categoriesOf(rows, property, ctx, t("No value")) : [],
    [rows, property, ctx, t],
  );
}

/** The series the widget's second field splits each group into. */
function useSeries(
  rows: BaseRow[],
  property: BaseProperty | undefined,
  ctx: BaseContext,
  dark: boolean,
): Series[] {
  const { t } = useTranslation();
  return useMemo(
    () => (property ? seriesOf(property, rows, ctx, dark, t) : []),
    [rows, property, ctx, dark, t],
  );
}

/** One number: all the records, or those whose date has passed. */
export function StatWidget({ widget, rows, properties, ctx }: WidgetProps) {
  const overdue = widget.mode === "overdue";
  const property = byId(properties, widget.field);
  const today = formatDate(new Date().toISOString(), false);
  const count = overdue
    ? rows.filter((row) => {
        if (!property) return false;
        const day = formatDate(cellValue(row, property, ctx), false);
        return !!day && day < today;
      }).length
    : rows.length;

  return (
    <div className={classes.stat}>
      <div className={classes.statTitle}>{widget.title}</div>
      <div
        className={classes.statValue}
        data-tone={overdue ? "danger" : undefined}
      >
        {count}
      </div>
    </div>
  );
}

const COUNTDOWN_UNITS = [
  "Countdown days",
  "Countdown hours",
  "Countdown minutes",
  "Countdown seconds",
];
const pad = (value: number) => String(value).padStart(2, "0");

/** The time left until the nearest date still to come. */
export function CountdownWidget({ widget, rows, properties, ctx }: WidgetProps) {
  const { t } = useTranslation();
  const property = byId(properties, widget.field);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const target = useMemo(() => {
    let best: number | null = null;
    for (const row of rows) {
      if (!property) break;
      const value = cellValue(row, property, ctx);
      if (typeof value !== "string" || !value) continue;
      // A date without a time is due at the end of its day.
      const time = new Date(
        /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T23:59:59` : value,
      ).getTime();
      if (Number.isNaN(time) || time <= now) continue;
      if (best === null || time < best) best = time;
    }
    return best;
  }, [rows, property, ctx, now]);

  const left = Math.max(0, (target ?? now) - now);
  const parts = [
    Math.floor(left / 86_400_000),
    Math.floor(left / 3_600_000) % 24,
    Math.floor(left / 60_000) % 60,
    Math.floor(left / 1000) % 60,
  ];

  return (
    <div className={classes.countdown}>
      <div className={classes.countdownTitle}>{widget.title}</div>
      <div className={classes.countdownBoxes}>
        {parts.map((value, index) => (
          <Fragment key={COUNTDOWN_UNITS[index]}>
            {index > 0 && <span className={classes.countdownColon}>:</span>}
            <div className={classes.countdownBox}>
              <span className={classes.countdownNumber}>{pad(value)}</span>
              <span className={classes.countdownUnit}>
                {t(COUNTDOWN_UNITS[index])}
              </span>
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** One bar per group, made of the series it holds. */
export function StackedBarsWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const field = byId(properties, widget.field);
  const seriesField = byId(properties, widget.seriesField);
  const categories = useCategories(rows, field, ctx);
  const series = useSeries(rows, seriesField, ctx, dark);

  if (!field || !seriesField) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const { top, step } = niceAxis(
    Math.max(1, ...categories.map((category) => category.rows.length)),
  );

  return (
    <div className={classes.chart}>
      <Legend series={series} />
      <div
        className={classes.bars}
        style={{ "--tick": `${(step / top) * 100}%` } as React.CSSProperties}
      >
        {categories.map((category) => {
          const counts = countSeries(category.rows, seriesField, ctx);
          return (
            <div className={classes.barRow} key={category.key}>
              <div className={classes.barLabel} title={category.label}>
                {category.label}
              </div>
              <div className={classes.barTrack}>
                <div
                  className={classes.bar}
                  style={{
                    width: `${(category.rows.length / top) * 100}%`,
                  }}
                >
                  {series.map((entry) => {
                    const count = counts.get(entry.key) ?? 0;
                    if (!count) return null;
                    return (
                      <div
                        className={classes.barSegment}
                        key={entry.key}
                        style={{ flexGrow: count, backgroundColor: entry.color }}
                      >
                        <span>{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
        <div className={classes.barRow}>
          <div className={classes.barLabel} />
          <div className={classes.axis}>
            {ticksOf(top, step).map((tick) => (
              <span key={tick} style={{ left: `${(tick / top) * 100}%` }}>
                {tick}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The groups of a field against the series of another, as a grid of cells. */
export function HeatmapWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const field = byId(properties, widget.field);
  const seriesField = byId(properties, widget.seriesField);
  const categories = useCategories(rows, field, ctx);
  const series = useSeries(rows, seriesField, ctx, dark);

  if (!field || !seriesField) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const matrix = categories.map((category) =>
    countSeries(category.rows, seriesField, ctx),
  );
  const values = matrix.flatMap((counts) => [...counts.values()]);
  const max = Math.max(1, ...values);
  const min = values.length ? Math.min(...values) : 0;

  return (
    <div className={classes.heatmap}>
      <div
        className={classes.heatmapGrid}
        style={{
          gridTemplateColumns: `auto repeat(${Math.max(1, series.length)}, minmax(0, 1fr))`,
        }}
      >
        <span />
        {series.map((entry) => (
          <span
            className={classes.heatmapColumn}
            key={entry.key}
            title={entry.label}
          >
            {entry.label}
          </span>
        ))}
        {categories.map((category, rowIndex) => (
          <Fragment key={category.key}>
            <span className={classes.heatmapRow} title={category.label}>
              {category.label}
            </span>
            {series.map((entry) => {
              const count = matrix[rowIndex].get(entry.key) ?? 0;
              const amount = count
                ? 0.3 + 0.7 * ((count - min) / Math.max(1, max - min))
                : 0;
              return (
                <span
                  className={classes.heatmapCell}
                  key={entry.key}
                  title={`${category.label} · ${entry.label}: ${count}`}
                  style={{
                    backgroundColor: count
                      ? mixHex("#ff7d4d", "#ffe9de", amount)
                      : undefined,
                  }}
                />
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className={classes.heatmapLegend}>
        <span>{max}</span>
        <span className={classes.heatmapScale} />
        <span>{min}</span>
      </div>
    </div>
  );
}

/** The records flowing from the groups of a field to the series of another. */
export function SankeyWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const field = byId(properties, widget.field);
  const seriesField = byId(properties, widget.seriesField);
  const categories = useCategories(rows, field, ctx);
  const series = useSeries(rows, seriesField, ctx, dark);

  if (!field || !seriesField) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const W = 560;
  const gap = 10;
  const nodeW = 10;
  const labelW = 88;
  const H = Math.max(180, Math.max(categories.length, series.length) * 40);
  const total = countSeries(rows, seriesField, ctx);
  const leftCounts = categories.map((category) => category.rows.length);
  const rightCounts = series.map((entry) => total.get(entry.key) ?? 0);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const scale =
    (H - gap * (Math.max(categories.length, series.length) - 1)) /
    Math.max(1, sum(leftCounts), sum(rightCounts));

  const stack = (counts: number[]) => {
    let y = 0;
    return counts.map((count) => {
      const height = Math.max(4, count * scale);
      const node = { y, height };
      y += height + gap;
      return node;
    });
  };
  const left = stack(leftCounts);
  const right = stack(rightCounts);
  const xa = nodeW;
  const xb = W - nodeW;
  const xm = (xa + xb) / 2;

  const colorOf = (color: string | undefined, index: number) =>
    color ? getChoiceSolid(color, dark) : SERIES_COLORS[index % SERIES_COLORS.length];

  const outAt = left.map(() => 0);
  const inAt = right.map(() => 0);
  const links: Array<{
    key: string;
    path: string;
    from: string;
    to: string;
  }> = [];

  categories.forEach((category, i) => {
    const counts = countSeries(category.rows, seriesField, ctx);
    series.forEach((entry, j) => {
      const count = counts.get(entry.key) ?? 0;
      if (!count) return;
      const thickness = Math.max(2, count * scale);
      const ya = left[i].y + outAt[i];
      const yb = right[j].y + inAt[j];
      outAt[i] += thickness;
      inAt[j] += thickness;
      links.push({
        key: `${category.key}-${entry.key}`,
        path:
          `M${xa},${ya} C${xm},${ya} ${xm},${yb} ${xb},${yb} ` +
          `L${xb},${yb + thickness} C${xm},${yb + thickness} ` +
          `${xm},${ya + thickness} ${xa},${ya + thickness} Z`,
        from: colorOf(category.color, i),
        to: entry.color,
      });
    });
  });

  return (
    <svg className={classes.sankey} viewBox={`0 0 ${W} ${H}`}>
      <defs>
        {links.map((link) => (
          <linearGradient
            key={link.key}
            id={`${uid}-${link.key}`}
            x1="0"
            x2="1"
            y1="0"
            y2="0"
          >
            <stop offset="0" stopColor={link.from} />
            <stop offset="1" stopColor={link.to} />
          </linearGradient>
        ))}
      </defs>
      {links.map((link) => (
        <path
          key={link.key}
          d={link.path}
          fill={`url(#${uid}-${link.key})`}
          fillOpacity={0.32}
        />
      ))}
      {categories.map((category, i) => (
        <g key={category.key}>
          <rect
            x={0}
            y={left[i].y}
            width={nodeW}
            height={left[i].height}
            rx={3}
            fill={colorOf(category.color, i)}
          />
          <text
            x={xa + 10}
            y={left[i].y + left[i].height / 2}
            dominantBaseline="middle"
            className={classes.sankeyLabel}
          >
            {clip(category.label, 8)}
          </text>
        </g>
      ))}
      {series.map((entry, j) => (
        <g key={entry.key}>
          <rect
            x={xb}
            y={right[j].y}
            width={nodeW}
            height={right[j].height}
            rx={3}
            fill={entry.color}
          />
          <text
            x={xb - 10}
            y={right[j].y + right[j].height / 2}
            dominantBaseline="middle"
            textAnchor="end"
            className={classes.sankeyLabel}
          >
            {clip(entry.label, 8)}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** One column per group, made of the series it holds. */
export function StackedColumnsWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const field = byId(properties, widget.field);
  const seriesField = byId(properties, widget.seriesField);
  const categories = useCategories(rows, field, ctx);
  const series = useSeries(rows, seriesField, ctx, dark);

  if (!field || !seriesField) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const { top, step } = niceAxis(
    Math.max(1, ...categories.map((category) => category.rows.length)),
  );

  return (
    <div className={classes.chart}>
      <Legend series={series} />
      <div className={classes.columns}>
        <div className={classes.columnsAxis}>
          {ticksOf(top, step)
            .reverse()
            .map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
        </div>
        <div
          className={classes.columnsPlot}
          style={{ "--tick": `${(step / top) * 100}%` } as React.CSSProperties}
        >
          {categories.map((category) => {
            const counts = countSeries(category.rows, seriesField, ctx);
            return (
              <div className={classes.column} key={category.key}>
                <div className={classes.columnArea}>
                  <div
                    className={classes.columnBar}
                    style={{
                      height: `${(category.rows.length / top) * 100}%`,
                    }}
                  >
                    {series.map((entry) => {
                      const count = counts.get(entry.key) ?? 0;
                      if (!count) return null;
                      return (
                        <div
                          className={classes.columnSegment}
                          key={entry.key}
                          style={{
                            flexGrow: count,
                            backgroundColor: entry.color,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
                <div className={classes.columnLabel}>
                  <span title={category.label}>{category.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The groups of a field, most records first. */
export function RankingWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const field = byId(properties, widget.field);
  const categories = useCategories(rows, field, ctx);

  if (!field) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const sorted = [...categories].sort(
    (a, b) => b.rows.length - a.rows.length,
  );
  const max = Math.max(1, ...sorted.map((category) => category.rows.length));

  return (
    <div className={classes.ranking}>
      {sorted.map((category) => (
        <div className={classes.rankRow} key={category.key}>
          <span
            className={classes.rankBar}
            style={{ width: `${(category.rows.length / max) * 100}%` }}
          />
          {category.userId ? (
            <span
              className={classes.rankAvatar}
              style={{ backgroundColor: userColor(category.userId) }}
            >
              {userInitials(category.label)}
            </span>
          ) : (
            <span
              className={classes.rankDot}
              style={{
                backgroundColor: category.color
                  ? getChoiceSolid(category.color, dark)
                  : SERIES_COLORS[0],
              }}
            />
          )}
          <span className={classes.rankName} title={category.label}>
            {category.label}
          </span>
          <span className={classes.rankCount}>{category.rows.length}</span>
        </div>
      ))}
    </div>
  );
}

/** The groups of a field as the steps of a funnel, in the field's order. */
export function FunnelWidget({
  widget,
  rows,
  properties,
  ctx,
  dark,
}: WidgetProps) {
  const { t } = useTranslation();
  const field = byId(properties, widget.field);
  const categories = useCategories(rows, field, ctx);

  if (!field) {
    return <Empty text={t("Choose a field in the widget settings")} />;
  }

  const W = 360;
  const labelW = 92;
  const stageH = 44;
  const gapH = 28;
  const maxW = W - labelW - 8;
  const first = Math.max(1, categories[0]?.rows.length ?? 0);
  const H = Math.max(60, categories.length * (stageH + gapH) - gapH + 8);
  const center = labelW + maxW / 2;

  return (
    <svg className={classes.funnel} viewBox={`0 0 ${W} ${H}`}>
      {categories.map((category, index) => {
        const count = category.rows.length;
        const top = index * (stageH + gapH) + 4;
        const next = categories[index + 1]?.rows.length ?? count * 0.8;
        const topWidth = Math.max(26, (count / first) * maxW);
        const bottomWidth = Math.max(26, (next / first) * maxW);
        const fill = category.color
          ? getChoiceSolid(category.color, dark)
          : SERIES_COLORS[index % SERIES_COLORS.length];
        const text = category.color
          ? getChoiceSolidText(category.color, dark)
          : "#1f2329";
        const previous = categories[index - 1]?.rows.length;
        return (
          <g key={category.key}>
            <text
              x={0}
              y={top + stageH / 2}
              dominantBaseline="middle"
              className={classes.funnelLabel}
            >
              {clip(category.label, 7)}
            </text>
            <line
              x1={labelW - 12}
              x2={Math.max(labelW - 12, center - topWidth / 2 - 6)}
              y1={top + stageH / 2}
              y2={top + stageH / 2}
              className={classes.funnelLine}
            />
            <polygon
              points={[
                `${center - topWidth / 2},${top}`,
                `${center + topWidth / 2},${top}`,
                `${center + bottomWidth / 2},${top + stageH}`,
                `${center - bottomWidth / 2},${top + stageH}`,
              ].join(" ")}
              fill={fill}
            />
            <text
              x={center}
              y={top + stageH / 2}
              dominantBaseline="middle"
              textAnchor="middle"
              className={classes.funnelCount}
              fill={text}
            >
              {count}
            </text>
            {previous !== undefined && previous > 0 && (
              <text
                x={center}
                y={top - gapH / 2}
                dominantBaseline="middle"
                textAnchor="middle"
                className={classes.funnelRate}
              >
                {Math.round((count / previous) * 100)}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
