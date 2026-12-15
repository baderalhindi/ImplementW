import {
  type CSSProperties,
  type ReactElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';

import { useI18n } from '@/shared/i18n/i18n.ts';
import { hoverTip } from '@/shared/ui/hoverTip.ts';

import { type ChartBucket } from '../charts.ts';
import { useLegendSide } from '../design/legendPosition.ts';

import { DonutChart } from './Charts.tsx';
import { donutGroupOf, DonutSizesContext } from './donutSizeContext.ts';
import { useDonutLayout } from './donutSize.ts';

/** The characters a legend's row is wider than its words and figure: its colour key, its gaps and its larger text. */
const HEADING_ROOM_CHARS = 6;

/** The least ring whose centre still writes the word under its total; a smaller one shows the total alone. */
const LABELLED_RING_PX = 160;

/**
 * Every donut and pie of the dashboards in one design (the user, 20 Nov 2026: "all the donut charts the same, with the legends"): the ring
 * (or disc) with its total in the centre, and beside it the legend as a table — each value with its colour key, the count (or its
 * formatted value), and the value's link where it opens records. Hovering a row lifts its segment, and the reverse. The governed widgets and
 * the designed visuals both draw it. A designed visual whose legend is off draws the ring alone, as large as its room: the legend stays for a
 * screen reader; hovering a segment shows its value's name, figure and share (DonutChart's tooltip, 1 Dec 2026).
 */
export function DonutWithLegend({
  buckets,
  caption,
  countHeading,
  totalLabel,
  active,
  onActive,
  pie = false,
  legend = true,
  formatTotal,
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
  /** Whether the legend is drawn (a designed visual's "Show the legend"); without it, the ring alone in a visual, its values named on hover. */
  legend?: boolean;
  /** How the centre writes the total: as the legend's figures are (DonutChart). */
  formatTotal?: ((total: number) => string) | undefined;
}): ReactElement {
  const { t } = useI18n();
  const lift = (key: string) => (active === null ? '' : active === key ? 'is-active' : 'is-dimmed');
  // The ring grows with the room it is given (a visual made larger), its legend beside it or under it, whichever draws it larger (1 Dec 2026).
  // Only in a designed visual, which gives the donut its room; elsewhere a donut keeps its usual size.
  const box = useRef<HTMLDivElement>(null);
  // Where the visual puts its legend (its legend position, 9 Dec 2026); null is Auto.
  const layout = useDonutLayout(box, legend, useLegendSide());
  // Donuts in visuals of one size on a page draw one ring, the least their rooms give (DonutSizesProvider, 2 Dec 2026).
  const sizes = useContext(DonutSizesContext);
  const id = useId();
  const [visualGroup, setVisualGroup] = useState<string | null>(null);
  // Read again on every drawing: a visual resized moves to its new size's group at once, and no longer draws the old group's rings.
  useLayoutEffect(() => {
    setVisualGroup(donutGroupOf(box.current));
  });
  const ringOnly = layout?.place === 'ring';
  // A ring alone is larger than one with its legend: each kind is matched among its own.
  const group = visualGroup === null || !ringOnly ? visualGroup : `${visualGroup}:ring`;
  const own = layout?.size ?? null;
  const report = sizes?.report;
  useEffect(() => {
    if (report === undefined || group === null) {
      return undefined;
    }
    report(id, group, own);
    return () => {
      report(id, group, null);
    };
  }, [report, id, group, own]);
  const shared = group === null ? undefined : sizes?.least(group);
  const size = own === null ? null : Math.min(own, shared ?? own);
  const valueHeading = t('dashboards.distribution.value');
  // The counts' heading reaches over the values' column: where the two would meet, only the counts' is written (15 Dec 2026).
  const headingsMeet =
    valueHeading.length + countHeading.length >
    Math.max(0, ...buckets.map((bucket) => bucket.text.length)) +
      Math.max(0, ...buckets.map((bucket) => String(bucket.value ?? bucket.count).length)) +
      HEADING_ROOM_CHARS;
  // Over or under the ring, the legend is one wrapped line of values, as Power BI draws a top or bottom legend; beside it, a table.
  const flow = layout?.place === 'top' || layout?.place === 'bottom';
  return (
    <div
      ref={box}
      className={
        ringOnly && size !== null && size < LABELLED_RING_PX
          ? 'distribution distribution--donut is-unlabelled'
          : 'distribution distribution--donut'
      }
      data-layout={layout?.place}
      data-overflow={layout?.overflows === true ? '' : undefined}
      style={
        size === null
          ? undefined
          : ({
              '--donut-size': `${String(size)}px`,
              // Drawn smaller as a whole when the ring and its whole legend do not fit the room at full size (donutLayout).
              ...(layout !== null && layout.scale < 1
                ? { '--donut-zoom': String(layout.scale) }
                : {}),
            } as CSSProperties)
      }
    >
      <DonutChart
        buckets={buckets}
        active={active}
        onActive={onActive}
        totalLabel={totalLabel}
        pie={pie}
        formatTotal={formatTotal}
      />
      <table
        className={
          flow
            ? 'widget__distribution distribution__donut is-flow'
            : 'widget__distribution distribution__donut'
        }
        role="table"
      >
        <caption className="visually-hidden">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              <span className={headingsMeet ? 'distribution__heading--unseen' : undefined}>
                {valueHeading}
              </span>
            </th>
            <th scope="col" role="columnheader">
              {/* Out of the column's width, so the counts sit close to their values (11 Dec 2026). */}
              <span className="distribution__count-heading">{countHeading}</span>
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {buckets.map((bucket) => (
            <tr
              key={bucket.key}
              role="row"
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
              <th scope="row" role="rowheader">
                <span className="distribution__key" aria-hidden="true" />
                {bucket.href === undefined ? (
                  bucket.members === undefined ? (
                    bucket.text
                  ) : (
                    <span {...hoverTip({ name: bucket.text, list: bucket.members })}>
                      {bucket.text}
                    </span>
                  )
                ) : (
                  <Link
                    className="drill-link"
                    to={bucket.href}
                    {...(bucket.hint === undefined && bucket.members === undefined
                      ? {}
                      : hoverTip({ name: bucket.text, detail: bucket.hint, list: bucket.members }))}
                  >
                    {bucket.text}
                  </Link>
                )}
              </th>
              <td role="cell">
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
    </div>
  );
}
