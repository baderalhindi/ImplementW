import { type CSSProperties, type PointerEvent, type ReactElement, useRef, useState } from 'react';
import { Link } from 'react-router';

import { useI18n } from '@/shared/i18n/i18n.ts';

import { type ChartBucket } from '../charts.ts';

import { DonutChart } from './Charts.tsx';
import { useDonutLayout } from './donutSize.ts';

/** Where the pointer is in the donut's box, and the box's size, so a tooltip opens towards the box's middle and stays inside it. */
interface PointerAt {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The pointer's distance a tooltip keeps. */
const TIP_OFFSET_PX = 8;

/** A tooltip's place beside the pointer, on the side towards the middle of its box, so it opens inside the box. */
function tipPlace(pointer: PointerAt, color: string): CSSProperties {
  const across =
    pointer.x > pointer.width / 2
      ? { right: `${String(pointer.width - pointer.x + TIP_OFFSET_PX)}px` }
      : { left: `${String(pointer.x + TIP_OFFSET_PX)}px` };
  const down =
    pointer.y > pointer.height / 2
      ? { bottom: `${String(pointer.height - pointer.y + TIP_OFFSET_PX)}px` }
      : { top: `${String(pointer.y + TIP_OFFSET_PX)}px` };
  const tint: Record<string, string> = { '--chart-color': color };
  return { ...across, ...down, ...tint };
}

/** The least ring whose centre still writes the word under its total; a smaller one shows the total alone. */
const LABELLED_RING_PX = 160;

/**
 * Every donut and pie of the dashboards in one design (the user, 20 Nov 2026: "all the donut charts the same, with the legends"): the ring
 * (or disc) with its total in the centre, and beside it the legend as a table — each value with its colour key, the count (or its
 * formatted value), and the value's link where it opens records. Hovering a row lifts its segment, and the reverse. The governed widgets and
 * the designed visuals both draw it. In a visual too small for a ring with its legend, the ring is drawn alone, as large as the room: the
 * legend stays for a screen reader, and hovering a segment opens a tooltip with its value's name, figure and share (1 Dec 2026).
 */
export function DonutWithLegend({
  buckets,
  caption,
  countHeading,
  totalLabel,
  active,
  onActive,
  pie = false,
}: {
  buckets: ChartBucket[];
  /** The table's name for a screen reader: the chart's title. */
  caption: string;
  /** The heading of the legend's second column: what is counted ("Projects"). */
  countHeading: string;
  /** The centre's word under the total. */
  totalLabel: string;
  active: string | null;
  onActive: (key: string | null) => void;
  pie?: boolean;
}): ReactElement {
  const { t } = useI18n();
  const lift = (key: string) => (active === null ? '' : active === key ? 'is-active' : 'is-dimmed');
  // The ring grows with the room it is given (a visual made larger), its legend beside it or under it, whichever draws it larger (1 Dec 2026).
  // Only in a designed visual, which gives the donut its room; elsewhere a donut keeps its usual size.
  const box = useRef<HTMLDivElement>(null);
  const layout = useDonutLayout(box);
  const size = layout?.size ?? null;
  const ringOnly = layout?.place === 'ring';
  const [pointer, setPointer] = useState<PointerAt | null>(null);
  const trackPointer = (event: PointerEvent<HTMLDivElement>) => {
    const element = box.current;
    if (element === null) {
      return;
    }
    const frame = element.getBoundingClientRect();
    setPointer({
      x: event.clientX - frame.left,
      y: event.clientY - frame.top,
      width: frame.width,
      height: frame.height,
    });
  };
  const hovered = buckets.find((bucket) => bucket.key === active);
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  return (
    <div
      ref={box}
      className={
        ringOnly && size !== null && size < LABELLED_RING_PX
          ? 'distribution distribution--donut is-unlabelled'
          : 'distribution distribution--donut'
      }
      data-layout={layout?.place}
      style={size === null ? undefined : ({ '--donut-size': `${String(size)}px` } as CSSProperties)}
      onPointerMove={ringOnly ? trackPointer : undefined}
      onPointerLeave={
        ringOnly
          ? () => {
              setPointer(null);
            }
          : undefined
      }
    >
      <DonutChart
        buckets={buckets}
        active={active}
        onActive={onActive}
        totalLabel={totalLabel}
        pie={pie}
      />
      <table className="widget__distribution distribution__donut">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t('dashboards.distribution.value')}</th>
            <th scope="col">{countHeading}</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr
              key={bucket.key}
              data-bucket={bucket.key}
              className={lift(bucket.key)}
              style={{ '--chart-color': bucket.color } as CSSProperties}
              onPointerEnter={() => {
                onActive(bucket.key);
              }}
              onPointerLeave={() => {
                onActive(null);
              }}
            >
              <th scope="row">
                <span className="distribution__key" aria-hidden="true" />
                {bucket.href === undefined ? (
                  bucket.text
                ) : (
                  <Link className="drill-link" to={bucket.href} title={bucket.hint}>
                    {bucket.text}
                  </Link>
                )}
              </th>
              <td>
                <span
                  className="widget__count figure"
                  dir={bucket.value === undefined ? 'ltr' : undefined}
                >
                  {bucket.value ?? bucket.count}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ringOnly && hovered !== undefined && pointer !== null && (
        <p className="chart-tip" aria-hidden="true" style={tipPlace(pointer, hovered.color)}>
          <span className="chart-tip__name">
            <span className="distribution__key" />
            {hovered.text}
          </span>
          <span className="chart-tip__figure" dir="ltr">
            {hovered.value ?? hovered.count}
            {total > 0 && (
              <span className="chart-tip__share">{` · ${String(Math.round((hovered.count * 100) / total))}%`}</span>
            )}
          </span>
        </p>
      )}
    </div>
  );
}
