import { type CSSProperties, type ReactElement, useId, useRef } from 'react';

import { useI18n } from '@/shared/i18n/i18n.ts';
import { hoverTip } from '@/shared/ui/hoverTip.ts';

import { type Scale } from './axes.ts';
import { type AxisProps } from './AxisCharts.tsx';
import { useLegendSide } from './legendPosition.ts';
import { useBoxSize } from './useBoxSize.ts';

// A designed line chart (TASK-112, more fields): one line per field value over the visual's groups, which run left to right in both languages
// (a period's order is the clock's, not the reading direction). Series are told apart by line style as well as colour (solid, dashed, dotted)
// and named in the legend; each point carries its value on hover; a group without a value breaks its line instead of dropping to 0. Its axes
// (axes.ts) are drawn as the bar and column charts' are; a value past a given start or end is clipped at the plot's edge. The chart
// is a picture with a name: the table under it (VisualBody) carries the same figures for a screen reader.

/** The drawing's size before its box is measured (and in a test, which lays nothing out); measured, it fills its visual. */
const DEFAULT_WIDTH = 640;
const DEFAULT_PLOT = 172;
/** The plot's least height when its visual is small. */
const MIN_PLOT = 96;
const TOP = 12;
const RIGHT = 16;
/** Room at the end for a secondary y-axis's ticks. */
const SECONDARY_RIGHT = 64;
/** Above this many groups only every n-th is labelled, so the labels do not overlap. */
const MAX_LABELS = 8;
const DASHES = [undefined, '7 4', '2 4'];

export interface LinePoint {
  key: string;
  text: string;
  values: (number | null)[];
}

/** A group's place along the plot, from `left` to the right edge. */
const xAt = (width: number, left: number, index: number, count: number) =>
  count === 1 ? (left + width - RIGHT) / 2 : left + ((width - left - RIGHT) * index) / (count - 1);

/** Consecutive points with a value form a run; a point without one breaks the line. */
function runs(
  values: (number | null)[],
  x: (index: number) => number,
  y: (value: number) => number,
): string[] {
  const result: string[] = [];
  let current: string[] = [];
  const close = () => {
    if (current.length > 1) {
      result.push(`M${current.join(' L')}`);
    }
    current = [];
  };
  values.forEach((value, index) => {
    if (value === null) {
      close();
      return;
    }
    current.push(`${String(x(index))} ${String(y(value))}`);
  });
  close();
  return result;
}

export function LineChart({
  title,
  points,
  series,
  format,
  scale,
  tick,
  axes,
  categoryTitle,
  valueTitle,
  secondary,
}: AxisProps & {
  /** A secondary y-axis on the right (8 Dec 2026): its scale and ticks, and which series (by index) are drawn against it. */
  secondary?: { scale: Scale; tick: (value: number) => string; of: readonly boolean[] } | undefined;
  title: string;
  points: LinePoint[];
  series: { key: string; text: string; color: string }[];
  /** Writes a value of the series at `index`. */
  format: (value: number, index: number) => string;
}): ReactElement {
  const { t } = useI18n();
  const clip = `line-plot-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const valueShown = axes.value.show;
  const categoryShown = axes.category.show;
  const valueTitleShown = valueShown && valueTitle !== null;
  const categoryTitleShown = categoryShown && categoryTitle !== null;
  // Room at the start for the ticks and the value axis's title, and under the plot for the groups' words and the category axis's title.
  const left = valueShown ? 64 + (valueTitleShown ? 20 : 0) : RIGHT;
  const under = categoryShown ? 36 + (categoryTitleShown ? 20 : 0) : 12;
  // The drawing takes its box's size in pixels, so a larger visual draws a larger chart, never empty room, and its words keep their size.
  const box = useRef<HTMLDivElement>(null);
  const measured = useBoxSize(box);
  const width = measured === null ? DEFAULT_WIDTH : Math.max(measured.width, 240);
  const plot = measured === null ? DEFAULT_PLOT : Math.max(measured.height - TOP - under, MIN_PLOT);
  const bottom = TOP + plot;
  const height = bottom + under;
  const right = secondary === undefined ? RIGHT : SECONDARY_RIGHT;
  const x = (index: number) => xAt(width - right + RIGHT, left, index, points.length);
  // A value past a given start or end is drawn outside the plot, which clips it.
  const yOn = (on: Scale) => (value: number) =>
    bottom - ((value - on.low) / (on.high - on.low)) * plot;
  const y = yOn(scale);
  const ySecondary = secondary === undefined ? y : yOn(secondary.scale);
  const yOf = (column: number) => (secondary?.of[column] === true ? ySecondary : y);
  const end = width - right;
  const every = Math.ceil(points.length / MAX_LABELS);
  const legendSide = useLegendSide();

  return (
    <div className="line-chart" data-legend={legendSide ?? undefined}>
      <ul className="trend__legend">
        {series.map((entry, index) => (
          <li key={entry.key}>
            <svg width="24" height="8" aria-hidden="true" focusable="false">
              <line
                x1="0"
                y1="4"
                x2="24"
                y2="4"
                className="line-chart__line"
                style={{ '--chart-color': entry.color } as CSSProperties}
                strokeDasharray={DASHES[index]}
              />
            </svg>
            {entry.text}
          </li>
        ))}
      </ul>
      <div ref={box} className="line-chart__box">
        <svg
          className="trend__chart line-chart__chart"
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          role="img"
          aria-label={t('dashboards.designer.lineLabel', { title, count: points.length })}
        >
          <defs>
            <clipPath id={clip}>
              <rect x={left} y={TOP - 6} width={end - left} height={plot + 12} />
            </clipPath>
          </defs>
          {axes.value.gridlines &&
            scale.ticks.map((value) => (
              <line
                key={value}
                className="line-chart__gridline"
                x1={left}
                x2={end}
                y1={y(value)}
                y2={y(value)}
              />
            ))}
          {valueShown && secondary !== undefined && (
            <g className="line-chart__axis">
              <line x1={end} x2={end} y1={TOP} y2={bottom} />
              {secondary.scale.ticks.map((value) => (
                <text key={value} x={end + 8} y={ySecondary(value) + 4} textAnchor="start">
                  {secondary.tick(value)}
                </text>
              ))}
            </g>
          )}
          {valueShown && (
            <g className="line-chart__axis">
              <line x1={left} x2={left} y1={TOP} y2={bottom} />
              {scale.ticks.map((value) => (
                <text key={value} x={left - 8} y={y(value) + 4} textAnchor="end">
                  {tick(value)}
                </text>
              ))}
              {valueTitleShown && (
                <text
                  className="line-chart__title"
                  transform="rotate(-90)"
                  x={-(TOP + bottom) / 2}
                  y={14}
                  textAnchor="middle"
                >
                  {valueTitle}
                </text>
              )}
            </g>
          )}
          {categoryShown && (
            <g className="line-chart__axis">
              <line x1={left} x2={end} y1={bottom} y2={bottom} />
              {points.map((point, index) =>
                index % every === 0 || index === points.length - 1 ? (
                  <text
                    key={point.key}
                    className="trend__label"
                    x={x(index)}
                    y={bottom + 24}
                    textAnchor={
                      points.length === 1
                        ? 'middle'
                        : index === 0
                          ? 'start'
                          : index === points.length - 1
                            ? 'end'
                            : 'middle'
                    }
                  >
                    {point.text}
                  </text>
                ) : null,
              )}
              {categoryTitleShown && (
                <text
                  className="line-chart__title"
                  x={(left + end) / 2}
                  y={bottom + 48}
                  textAnchor="middle"
                >
                  {categoryTitle}
                </text>
              )}
            </g>
          )}
          <g clipPath={`url(#${clip})`}>
            {series.map((entry, column) => {
              const values = points.map((point) => point.values[column] ?? null);
              const style = { '--chart-color': entry.color } as CSSProperties;
              return (
                <g key={entry.key}>
                  {runs(values, x, yOf(column)).map((path) => (
                    <path
                      key={path}
                      d={path}
                      className="line-chart__line"
                      style={style}
                      strokeDasharray={DASHES[column]}
                    />
                  ))}
                  {values.map((value, index) =>
                    value === null ? null : (
                      <g
                        key={points[index]?.key ?? index}
                        {...hoverTip({
                          name: `${points[index]?.text ?? ''} · ${entry.text}`,
                          figure: format(value, column),
                          color: entry.color,
                        })}
                      >
                        <circle
                          className="line-chart__point"
                          style={style}
                          cx={x(index)}
                          cy={yOf(column)(value)}
                          r={4}
                        />
                        {/* A larger, unseen target round the point, so the pointer finds it. */}
                        <circle
                          className="line-chart__hit"
                          cx={x(index)}
                          cy={yOf(column)(value)}
                          r={12}
                        />
                      </g>
                    ),
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
