import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

import { OnPlanBadge } from '@/features/projects/components/FollowUpBadges.tsx';
import { useProjectLookups } from '@/features/projects/useProjectLookups.ts';
import { formatPoints } from '@/features/projects/presentation.ts';
import { hoverTip } from '@/shared/ui/hoverTip.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { sarExactLabel } from '@/shared/format/money.ts';
import { TableContainer } from '@/shared/ui/Layout.tsx';

import { type PortfolioFilters } from '../api/dashboardsApi.ts';
import { type DashboardPlace } from '../api/types.ts';
import { bucketColors, type ChartBucket } from '../charts.ts';
import { GaugeChart } from '../components/Charts.tsx';
import { DonutWithLegend } from '../components/DonutWithLegend.tsx';
import { drawnAxes, valueScale } from './axes.ts';
import { AxisBarChart, AxisColumnChart, type AxisProps, SeriesLegend } from './AxisCharts.tsx';
import { ColumnTable } from './ColumnTable.tsx';
import { formatAt, isAutomatic, readsAs } from './figureFormat.ts';
import { HeatmapChart } from './HeatmapChart.tsx';
import {
  heatmapLabel,
  heatmapMatrix,
  RISK_HEATMAP_COLUMNS,
  RISK_HEATMAP_ROWS,
  riskMatrixKept,
} from './heatmap.ts';
import { legendGroups, legendOf } from './legend.ts';
import { useLegendSide } from './legendPosition.ts';
import { LineChart } from './LineChart.tsx';
import { MapVisual } from './MapVisual.tsx';
import { RISK_GROUP_FIELD, riskRatingTone } from './riskFields.ts';
import { RiskMatrixVisual } from './RiskMatrixVisual.tsx';
import { useDesignRiskMatrix } from './riskMatrixContext.ts';
import { hasColumns } from './tableColumns.ts';
import { Coverage } from '../insights/figures.tsx';
import { isStatusScale, labelOfValue } from '../presentation.ts';
import {
  type FieldAggregation,
  type FieldDescriptor,
  type FieldType,
  type VisualGroup,
  type VisualResult,
} from './designApi.ts';
import {
  fieldName,
  fieldParts,
  fieldValueText,
  formatFieldValue,
  isCounted,
  isDateType,
  isPercentValue,
  valueTypeOf,
} from './fields.ts';
import { isRecordCount, isRecordsSource, type RecordsSource, recordWords } from './recordFields.ts';
import { sourceOf } from './recordSources.ts';
import {
  drillPath,
  drillSetPath,
  fieldGroupText,
  formatValue,
  groupText,
  isPercent,
  visualName,
} from './visuals.ts';
import { type StatusTone } from '@/shared/ui/StatusBadge.tsx';
import { useCan } from '@/features/identity-access/permissions/permissions.ts';

const ON_PLAN_TONE: Record<string, StatusTone> = {
  ON_TRACK: 'positive',
  LATE: 'warning',
  STALLED: 'negative',
};

/** The slices a pie or donut draws: past this, the smallest go together as one. */
const SHARES = 6;

/** One value a visual draws: a Portfolio figure or a field's calculation, with its words, its format and the records it opens. */
interface Series {
  key: string;
  text: string;
  format: (value: number | null) => string;
  percent: boolean;
  /**
   * What its figures read as (figureFormat.ts `readsAs`: its format's style, else what it counts), so a value axis writes its ticks as its
   * first series does where every series reads alike: PERCENT, SAR, DATE, a count...
   */
  unit: string;
  /** The figure's exact amount, for a card's tooltip; undefined where the short form is exact. */
  exact: (value: number) => string | undefined;
  drill: (key: string | null) => string | undefined;
}

/** A stacked bar's whole: the sum of its series' figures, null when none has one. */
function barTotal(values: readonly (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0);
}

/** A column chart split by a Legend writes its columns' figures up to this many series; beyond, the figures are in the tooltips only. */
const MAX_WRITTEN_SERIES = 3;

const SERIES_COLORS = [
  'var(--chart-category-1)',
  'var(--chart-category-2)',
  'var(--chart-category-3)',
];

/**
 * A visual's figures drawn as its type says. With `filters` (on the dashboard, not in the designer) each figure opens the records it counts, as
 * round 8 point 01 has every count do, unless the visual has filters of its own; a field's value opens nothing, as no list filters by it. A field value reads by the type the API
 * returns with it (`valueTypes`); `fields`, the designer's catalogue, stands in where none came. A map places its groups by the dashboard's
 * `places`.
 */
export function VisualBody({
  visual,
  filters: dashboardFilters,
  fields = [],
  places = [],
}: {
  visual: VisualResult;
  filters?: PortfolioFilters | undefined;
  fields?: readonly FieldDescriptor[] | undefined;
  places?: DashboardPlace[] | undefined;
}): ReactElement {
  const { t, language } = useI18n();
  // A visual with filters of its own opens no records (11 Dec 2026): the lists filter by the dashboard's filters only, so they would hold more than
  // the figure counts.
  const filters = (visual.filters?.length ?? 0) > 0 ? undefined : dashboardFilters;
  const legendSide = useLegendSide();
  const lookups = useProjectLookups();
  const riskMatrix = useDesignRiskMatrix();
  const [active, setActive] = useState<string | null>(null);
  // A chart with a Legend (legend.ts) is drawn from a group per category with a value per Legend value.
  const legend = legendGroups(visual);
  const legendField = legendOf(visual);
  const groups = legend?.groups ?? visual.groups ?? [];

  if (hasColumns(visual)) {
    // A column table (tableColumns.ts) is drawn from its `table`, not its groups.
    const table = visual.table ?? null;
    return table === null || table.rows.length === 0 ? (
      <p className="state">{t('dashboards.noData')}</p>
    ) : (
      <ColumnTable
        caption={visualName(visual, language)}
        columns={visual.columns ?? []}
        table={table}
        showTotals={visual.showTotals !== false}
        formats={visual.formats}
        filters={filters}
      />
    );
  }

  // A card of records (risks, requests) with none reads 0, a count of nothing; a project figure with no project to measure reads "No data"
  // (20 Nov 2026).
  const countsNone =
    visual.visualType === 'CARD' && isRecordsSource(sourceOf(visual)) && groups.length > 0;
  if (!countsNone && (groups.length === 0 || groups.every((group) => group.projects === 0))) {
    return <p className="state">{t('dashboards.noData')}</p>;
  }

  const fieldValues = visual.values ?? [];
  const onFields = fieldValues.length > 0;
  // A card's or gauge's notes under its figure, such as "1 of 177 projects have a value", unless its settings turn them off (11 Dec 2026).
  const noted = visual.showCoverage !== false;
  const groupField = visual.groupField ?? null;
  const figureSeries: Series[] = onFields
    ? fieldValues.map((value, index) => {
        const type = valueTypeOf(visual, index, fields);
        const counted = fieldUnit(value.aggregation, type);
        // Its format (13 Dec 2026, figureFormat.ts): the figure is written as it says wherever the visual writes it.
        const format = formatAt(visual, index);
        return {
          key: `${value.field}:${value.aggregation}`,
          text: fieldValueText(value, language),
          format: (figure: number | null) =>
            formatFieldValue(value.aggregation, type, figure, t, language, format),
          percent: isPercentValue(value.aggregation, type),
          // A date takes no format.
          unit: counted === 'DATE' ? counted : readsAs(counted, format),
          exact: (figure: number) =>
            !isCounted(value.aggregation) && type === 'SAR'
              ? sarExactLabel(String(figure), t)
              : undefined,
          drill: () => undefined,
        };
      })
    : visual.measures.map((measure, index) => ({
        key: measure,
        text: t(`dashboards.designer.measure.${measure}`),
        format: (figure) => formatValue(measure, figure, t, formatAt(visual, index)),
        percent: isPercent(measure),
        unit: readsAs(isPercent(measure) ? 'PERCENT' : measure, formatAt(visual, index)),
        exact: (figure) => (measure === 'VALUE_SAR' ? sarExactLabel(String(figure), t) : undefined),
        drill: (key) =>
          filters === undefined ? undefined : drillPath(measure, visual.groupBy, key, filters),
      }));
  const [figure] = figureSeries;
  // With a Legend, one series per value of its field, each written as its one figure is, coloured as a status scale or categorically.
  const series: Series[] =
    legend === null || legendField === null || figure === undefined
      ? figureSeries
      : legend.series.map((one) => ({
          ...figure,
          key: `legend:${one.key ?? 'none'}`,
          text: fieldGroupText(
            legendField,
            null,
            {
              key: one.key,
              label: one.label,
              projects: 0,
              measured: 0,
              valueEntered: 0,
              values: [],
              onPlan: null,
            },
            t,
            language,
            riskMatrix,
          ),
        }));
  // A field whose values have colours of their own: a status scale (RAG), and a risk's rating (green, orange, red; 9 Dec 2026).
  const toned = (field: string | null): field is string =>
    field !== null &&
    (field === RISK_GROUP_FIELD || isStatusScale(fieldParts(field).projectionCode));
  const toneOf = (field: string, key: string | null): StatusTone =>
    key === null || key === 'none' || key === 'other'
      ? 'neutral'
      : field === RISK_GROUP_FIELD
        ? riskRatingTone(key, riskMatrix)
        : labelOfValue(fieldParts(field).projectionCode, key, null, language, t).tone;
  const seriesColors =
    legend === null || legendField === null
      ? SERIES_COLORS
      : bucketColors(
          legend.series.map((one) =>
            toned(legendField) ? toneOf(legendField, one.key) : 'neutral',
          ),
          toned(legendField),
        );
  // One figure grouped by a toned field: each bar or column in its value's colour.
  const groupColors =
    legend === null && toned(groupField)
      ? bucketColors(
          groups.map((group) => toneOf(groupField, group.key)),
          true,
        )
      : null;
  const seriesColor = (index: number) => seriesColors[index] ?? 'var(--chart-single)';
  const first = series[0];
  if (first === undefined) {
    return <p className="state">{t('dashboards.noData')}</p>;
  }
  const measure = onFields ? null : (visual.measures[0] ?? null);
  // A visual on a record source counts its records: its groups' counts are risks or requests, and no list opens from them.
  const records = isRecordsSource(visual.source) ? visual.source : null;
  const onRisks = records === 'RISKS';
  const countOf = (group: VisualGroup | undefined) =>
    (records === null ? null : group?.records) ?? group?.projects ?? 0;
  const projectsHint = (count: number) =>
    records !== null
      ? t(recordWords('recordGroupHint', records), { count })
      : t('dashboards.drill.projects', { count });
  const text = (index: number) => {
    const group = groups[index];
    if (group === undefined) {
      return '';
    }
    return groupField === null
      ? groupText(visual.groupBy, group, lookups, t, language)
      : fieldGroupText(groupField, visual.groupDateUnit ?? null, group, t, language, riskMatrix);
  };
  const rowDrill = (key: string | null) =>
    onFields || filters === undefined
      ? undefined
      : drillPath('PROJECTS', visual.groupBy, key, filters);
  const groupHeading =
    groupField === null
      ? visual.groupBy === 'NONE'
        ? null
        : t(`dashboards.designer.groupBy.${visual.groupBy}`)
      : fieldName(groupField, language);

  /** The axes of a bar, column or line chart over `values`: a percentage from 0 to 100, a date from its earliest, any other from zero. */
  /** The value axis over `values` of the series `drawn` (a line's primary or secondary ones; every series otherwise), within `range`. */
  const valueAxis = (
    values: number[],
    drawn: Series[],
    range: { min: number | null; max: number | null },
  ): Pick<AxisProps, 'scale' | 'tick'> => {
    const [lead = first] = drawn;
    const alike = drawn.every((one) => one.unit === lead.unit);
    return {
      scale: valueScale(values, range, {
        percent: drawn.every((one) => one.percent),
        zero: !(alike && lead.unit === 'DATE'),
      }),
      tick: (value) => (alike ? lead.format(value) : formatPoints(value)),
    };
  };
  const axisProps = (values: number[], drawn: Series[] = series): AxisProps => {
    const axes = drawnAxes(visual);
    return {
      axes,
      ...valueAxis(values, drawn, axes.value),
      categoryTitle: axes.category.title?.[language] ?? null,
      valueTitle: axes.value.title?.[language] ?? null,
    };
  };
  const figuresOf = (rows: VisualGroup[]) =>
    rows.flatMap((group) => group.values.filter((value): value is number => value !== null));

  switch (visual.visualType) {
    case 'CARD': {
      const [whole] = groups;
      if (whole === undefined) {
        return <p className="state">{t('dashboards.noData')}</p>;
      }
      const second = series[1];
      const lead = whole.values[0] ?? null;
      return (
        // The figure's tooltip covers the card's whole body, not its number alone (2 Dec 2026: a card that opens nothing showed it only on the
        // number); a card that opens its records shows its link's tooltip instead.
        <div
          className="visual-card"
          {...(lead === null
            ? {}
            : hoverTip({ name: first.text, figure: first.exact(lead) ?? first.format(lead) }))}
        >
          <span className="home__tile-value" dir="auto">
            {first.format(lead)}
          </span>
          {measure === 'GAP_POINTS' && <OnPlanBadge status={whole.onPlan} />}
          {second !== undefined && (
            <FigureText
              text={`${second.text}: ${second.format(whole.values[1] ?? null)}`}
              href={second.drill(null)}
            />
          )}
          {noted && first.percent && (
            <span className="insights__coverage">{t('dashboards.insights.simpleAverage')}</span>
          )}
          {!noted ? null : onFields ? (
            <FieldCoverage
              count={whole.measured}
              of={countOf(whole)}
              records={records}
              shown={fieldValues[0] === undefined || !isRecordCount(fieldValues[0])}
            />
          ) : measure !== null && (isPercent(measure) || measure === 'GAP_POINTS') ? (
            <Coverage kind="progress" count={whole.measured} of={whole.projects} />
          ) : measure === 'VALUE_SAR' ? (
            <Coverage kind="value" count={whole.valueEntered} of={whole.projects} />
          ) : null}
        </div>
      );
    }
    case 'GAUGE': {
      const value = groups[0]?.values[0] ?? null;
      return (
        <div
          className="visual-gauge"
          {...hoverTip({ name: first.text, figure: first.format(value) })}
        >
          <GaugeChart
            rings={[{ key: first.key, value, color: 'var(--chart-category-1)' }]}
            lead={first.format(value)}
          />
          {!noted ? null : onFields ? (
            <FieldCoverage
              count={groups[0]?.measured ?? 0}
              of={countOf(groups[0])}
              records={records}
            />
          ) : (
            <Coverage
              kind="progress"
              count={groups[0]?.measured ?? 0}
              of={groups[0]?.projects ?? 0}
            />
          )}
        </div>
      );
    }
    case 'BAR': {
      const withoutStage =
        visual.groupBy === 'STAGE'
          ? (groups.find((group) => group.key === null)?.projects ?? 0)
          : 0;
      const bars = (
        <AxisBarChart
          {...axisProps(
            groups.flatMap((group) => {
              // A bar split by its Legend is its series stacked: the scale runs to the whole bar.
              const total = barTotal(group.values);
              return total === null ? [] : [total];
            }),
          )}
          buckets={groups.map((group, index) => {
            const total = legend === null ? (group.values[0] ?? null) : barTotal(group.values);
            return {
              key: group.key ?? 'none',
              value: total,
              figure: first.format(total),
              text: text(index),
              color: groupColors?.[index] ?? 'var(--chart-single)',
              href: first.drill(group.key),
              hint: projectsHint(countOf(group)),
              ...(legend === null
                ? {}
                : {
                    segments: series.map((one, at) => ({
                      key: one.key,
                      value: group.values[at] ?? null,
                      name: one.text,
                      figure: one.format(group.values[at] ?? null),
                      color: seriesColor(at),
                    })),
                  }),
            };
          })}
          active={active}
          onActive={setActive}
        />
      );
      return (
        <>
          {legend !== null ? (
            // A bar chart split by its Legend names its series as a column chart does, at the visual's legend position.
            <div className="axis-chart" data-legend={legendSide ?? undefined}>
              <SeriesLegend
                series={series.map((one, index) => ({
                  key: one.key,
                  text: one.text,
                  color: seriesColor(index),
                }))}
              />
              {bars}
            </div>
          ) : (
            bars
          )}
          {withoutStage > 0 && filters !== undefined && (
            // Review round 8, point 09: projects with no stage yet have no plan set up; the chart says where to set it.
            <StagePlanHint
              withoutStage={withoutStage}
              withStage={groups.reduce(
                (sum, group) => sum + (group.key === null ? 0 : group.projects),
                0,
              )}
              href={drillPath('PROJECTS', 'STAGE', null, filters) ?? ''}
            />
          )}
        </>
      );
    }
    case 'PIE':
    case 'DONUT': {
      // A share of a whole: the five largest groups, then the rest together as "Other", so six fills tell them apart.
      const shares = groups
        .map((group, index) => ({
          key: group.key ?? 'none',
          group: group.key,
          count: Math.max(0, group.values[0] ?? 0),
          projects: countOf(group),
          text: text(index),
          href: first.drill(group.key),
          hint: projectsHint(countOf(group)),
          members: undefined as readonly string[] | undefined,
        }))
        .filter((share) => share.count > 0)
        .sort((a, b) => b.count - a.count);
      // "Others" names what it puts together in its tooltip and opens those groups together where the list can (4 Dec 2026).
      const rest = shares.slice(SHARES - 1);
      const restProjects = rest.reduce((sum, share) => sum + share.projects, 0);
      const restHref =
        measure === null || filters === undefined
          ? undefined
          : drillSetPath(
              measure,
              visual.groupBy,
              rest.map((share) => share.group),
              filters,
            );
      const shown =
        shares.length > SHARES
          ? [
              ...shares.slice(0, SHARES - 1),
              {
                key: 'other',
                group: null,
                count: rest.reduce((sum, share) => sum + share.count, 0),
                projects: restProjects,
                text: t('dashboards.designer.other', { count: rest.length }),
                href: restHref,
                hint: restHref === undefined ? undefined : projectsHint(restProjects),
                members: rest.map((share) =>
                  t('dashboards.designer.otherMember', {
                    name: share.text,
                    figure: first.format(share.count),
                  }),
                ),
              },
            ]
          : shares;
      // The on-plan indicator and a status field on a RAG-like scale keep their own colours; any other grouping takes categorical fills.
      const colors =
        visual.groupBy === 'ON_PLAN'
          ? bucketColors(
              shown.map((share) => ON_PLAN_TONE[share.key] ?? 'neutral'),
              true,
            )
          : toned(groupField)
            ? bucketColors(
                shown.map((share) => toneOf(groupField, share.key)),
                true,
              )
            : bucketColors(
                shown.map(() => 'neutral'),
                false,
              );
      const buckets: ChartBucket[] = shown.map(
        ({ group: _group, projects: _projects, ...share }, index) => ({
          ...share,
          value: first.format(share.count),
          color: colors[index] ?? 'var(--chart-single)',
        }),
      );
      return (
        <DonutWithLegend
          buckets={buckets}
          caption={visualName(visual, language)}
          countHeading={first.text}
          totalLabel={t('dashboards.distribution.total')}
          active={active}
          onActive={setActive}
          pie={visual.visualType === 'PIE'}
          legend={visual.showLegend !== false}
          formatTotal={(total) => first.format(total)}
        />
      );
    }
    case 'COLUMN':
      return (
        <AxisColumnChart
          {...axisProps(figuresOf(groups))}
          groups={groups.map((group, index) => ({
            key: group.key ?? 'none',
            text: text(index),
            values: group.values,
            href: first.drill(group.key),
            hint: projectsHint(countOf(group)),
            color: groupColors?.[index],
          }))}
          series={series.map((one, index) => ({
            key: one.key,
            text: one.text,
            color: seriesColor(index),
          }))}
          missing={t('dashboards.insights.notAvailable')}
          format={(value, index) => (series[index] ?? first).format(value)}
          figures={legend === null || series.length <= MAX_WRITTEN_SERIES}
        />
      );
    case 'HEATMAP': {
      // Rows by the group field, columns by the columns field, a cell per pair (heatmap.ts).
      const rowsField = groupField;
      const columnsField = visual.columnField ?? null;
      if (rowsField === null || columnsField === null) {
        return <p className="state">{t('dashboards.noData')}</p>;
      }
      // Risks by probability and impact (either way round) are the risk matrix: drawn as the Risk register draws it, each cell in its rating's
      // colour and words with its number of risks, probability rising up the rows (22 Nov 2026, "coloured as the risk matrix").
      const pair = [rowsField, columnsField];
      if (
        onRisks &&
        riskMatrix !== null &&
        pair.includes(RISK_HEATMAP_ROWS) &&
        pair.includes(RISK_HEATMAP_COLUMNS)
      ) {
        const cells = heatmapMatrix(groups);
        const byProbability = rowsField === RISK_HEATMAP_ROWS;
        return (
          <div className="visual__risk-matrix">
            <RiskMatrixVisual
              matrix={riskMatrixKept(riskMatrix, visual, cells.rows)}
              caption={visualName(visual, language)}
              countAt={(probability, impact) =>
                (byProbability
                  ? cells.cell(String(probability), String(impact))
                  : cells.cell(String(impact), String(probability))
                )?.values[0] ?? 0
              }
              countText={isAutomatic(formatAt(visual, 0)) ? undefined : first.format}
              probabilityName={(level) =>
                heatmapLabel(visual, byProbability ? 'rows' : 'columns', String(level))
              }
              impactName={(level) =>
                heatmapLabel(visual, byProbability ? 'columns' : 'rows', String(level))
              }
            />
          </div>
        );
      }
      return (
        <HeatmapChart
          caption={visualName(visual, language)}
          groups={groups}
          rowsHeading={fieldName(rowsField, language)}
          columnsHeading={fieldName(columnsField, language)}
          rowText={(group) =>
            heatmapLabel(visual, 'rows', group.key)?.[language] ??
            fieldGroupText(rowsField, null, group, t, language, riskMatrix)
          }
          columnText={(group) =>
            heatmapLabel(visual, 'columns', group.key)?.[language] ??
            fieldGroupText(columnsField, null, group, t, language, riskMatrix)
          }
          format={first.format}
          cellHint={(group) => projectsHint(countOf(group))}
        />
      );
    }
    case 'MAP':
      return (
        <MapVisual
          visual={visual}
          places={places}
          figureName={first.text}
          format={first.format}
          drill={(groupBy, key) =>
            measure === null || filters === undefined
              ? undefined
              : drillPath(measure, groupBy, key, filters)
          }
        />
      );
    case 'SECTION':
    case 'CONTAINER':
    case 'TEXT':
      // A section is drawn from the dashboard's own sources (SectionBody), a container as a frame round its visuals, a text box as its words
      // (TextBoxBody): never from figures.
      return <p className="state">{t('dashboards.noData')}</p>;
    case 'LINE': {
      // The groups along the x axis in key order (a period runs left to right); the projects with no value have no place on it and are in the table.
      const points = groups
        .map((group, index) => ({ group, text: text(index) }))
        .filter(
          (point): point is { group: VisualGroup & { key: string }; text: string } =>
            point.group.key !== null,
        )
        .sort((a, b) => a.group.key.localeCompare(b.group.key));
      // A value on the secondary y-axis (8 Dec 2026) is drawn against its own scale, from its own figures; the rest against the primary one.
      const secondary = series.map(
        (_, index) => legend === null && fieldValues[index]?.secondary === true,
      );
      const figuresOn = (onSecondary: boolean) =>
        points.flatMap((point) =>
          point.group.values.filter(
            (value, index): value is number =>
              value !== null && (secondary[index] ?? false) === onSecondary,
          ),
        );
      const seriesOn = (onSecondary: boolean) =>
        series.filter((_, index) => (secondary[index] ?? false) === onSecondary);
      return (
        <>
          <LineChart
            {...axisProps(figuresOn(false), seriesOn(false))}
            secondary={
              secondary.includes(true)
                ? {
                    ...valueAxis(figuresOn(true), seriesOn(true), { min: null, max: null }),
                    of: secondary,
                  }
                : undefined
            }
            title={visualName(visual, language)}
            points={points.map((point) => ({
              key: point.group.key,
              text: point.text,
              values: point.group.values,
            }))}
            series={series.map((one, index) => ({
              key: one.key,
              text: one.text,
              color: seriesColor(index),
            }))}
            format={(value, index) => (series[index] ?? first).format(value)}
          />
          <details className="widget__data">
            <summary>{t('dashboards.trend.showTable')}</summary>
            <ValuesTable
              caption={visualName(visual, language)}
              groupHeading={groupHeading}
              groups={groups}
              series={series}
              text={text}
              rowDrill={rowDrill}
            />
          </details>
        </>
      );
    }
    case 'TABLE':
      return (
        <ValuesTable
          caption={visualName(visual, language)}
          groupHeading={groupHeading}
          groups={groups}
          series={series}
          text={text}
          rowDrill={rowDrill}
        />
      );
  }
}

/** What a field value's figures are: a count, a share in %, a date, or the field's own type. */
function fieldUnit(aggregation: FieldAggregation, type: FieldType): string {
  if (isCounted(aggregation)) {
    return 'COUNT';
  }
  if (aggregation === 'SHARE_TRUE') {
    return 'PERCENT';
  }
  return isDateType(type) ? 'DATE' : type;
}

/** A visual's figures as a table: a row per group, a column per value; a table visual's body and a line's accessible fallback. */
function ValuesTable({
  caption,
  groupHeading,
  groups,
  series,
  text,
  rowDrill,
}: {
  caption: string;
  groupHeading: string | null;
  groups: VisualGroup[];
  series: Series[];
  text: (index: number) => string;
  rowDrill: (key: string | null) => string | undefined;
}): ReactElement {
  return (
    <TableContainer caption={caption}>
      <thead>
        <tr>
          {groupHeading !== null && <th scope="col">{groupHeading}</th>}
          {series.map((one) => (
            <th key={one.key} scope="col">
              {one.text}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groups.map((group, index) => (
          <tr key={group.key ?? 'none'}>
            {groupHeading !== null && (
              <th scope="row">
                <FigureText text={text(index)} href={rowDrill(group.key)} />
              </th>
            )}
            {series.map((one, column) => (
              <td key={one.key} dir="auto">
                {one.format(group.values[column] ?? null)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </TableContainer>
  );
}

/** How many of a field visual's projects have its first value revealed (the others are unknown, restricted or masked). */
function FieldCoverage({
  count,
  of,
  records = null,
  shown = true,
}: {
  count: number;
  of: number;
  /** The record source the visual counts: then of its records (risks, requests). */
  records?: RecordsSource | null;
  /** False for the number of records, which every record has. */
  shown?: boolean;
}): ReactElement | null {
  const { t } = useI18n();
  return shown ? (
    <span className="insights__coverage">
      {t(
        records === null
          ? 'dashboards.designer.fieldCoverage'
          : recordWords('recordFieldCoverage', records),
        {
          count,
          total: of,
        },
      )}
    </span>
  ) : null;
}

/** A figure's words, as a link to its records when it has one. */
function FigureText({ text, href }: { text: string; href: string | undefined }): ReactElement {
  return href === undefined ? (
    <span className="insights__coverage">{text}</span>
  ) : (
    <Link className="insights__coverage drill-link" to={href}>
      {text}
    </Link>
  );
}

/** Round 8, point 09: where projects have no stage yet, the stage chart says so and offers the way to set their plans up. */
function StagePlanHint({
  withoutStage,
  withStage,
  href,
}: {
  withoutStage: number;
  withStage: number;
  href: string;
}): ReactElement {
  const { t } = useI18n();
  const setsStagePlans = useCan('PROJECT_REGISTER', 'PROGRESS_SUBMIT');
  return (
    <div className="insights__empty-hint" role="note">
      <p>
        {withStage === 0
          ? t('dashboards.insights.stagePlanNone')
          : t('dashboards.insights.stagePlanSome', { count: withoutStage })}
      </p>
      <Link className="button" to={href}>
        {t(
          setsStagePlans
            ? 'dashboards.insights.setUpStagePlans'
            : 'dashboards.insights.viewWithoutStagePlan',
        )}
      </Link>
    </div>
  );
}
