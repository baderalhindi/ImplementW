import { type PortfolioFilters } from '../api/dashboardsApi.ts';
import { type PortfolioInsights } from '../api/insightTypes.ts';
import { type DashboardView, type DashboardWidgetResult } from '../api/types.ts';
import { chartForm } from '../charts.ts';
import { insightBlockShown } from '../insights/insightSections.ts';
import { visibleWidgets } from '../layout.ts';
import { hasNoData } from '../presentation.ts';
import { type Visual } from './designApi.ts';

/**
 * What the dashboard's own sections are drawn from: the insights and the dashboard's view (its map and governed widgets), both under the
 * dashboard's filters. On the dashboard `map` sets the region and city filters from the map; the designer draws the same without it.
 */
export interface SectionSources {
  insights: PortfolioInsights | undefined;
  view: DashboardView | undefined;
  filters: PortfolioFilters;
  showsCompletion: boolean;
  map?:
    | {
        selectedRegion: string | undefined;
        onSelectRegion: (region: string | undefined) => void;
        onFilterCity: (city: string | undefined) => void;
      }
    | undefined;
}

/**
 * Whether a DASHBOARD_WIDGET visual's widget draws a donut (a distribution of few values): it then sizes its ring to its room and takes the
 * legend switch, as a designed donut does (2 Dec 2026).
 */
export function drawsDonutWidget(
  visual: { section?: string | null | undefined; widgetCode?: string | null | undefined },
  view: DashboardView | undefined,
): boolean {
  if (visual.section !== 'DASHBOARD_WIDGET') {
    return false;
  }
  const widget = widgetOf(visual.widgetCode, view);
  return (
    widget?.data !== null &&
    widget?.data !== undefined &&
    (widget.widgetType === 'STATUS_DISTRIBUTION' ||
      widget.widgetType === 'BAR_COLUMN' ||
      widget.widgetType === 'DONUT_PIE') &&
    widget.data.distribution.length > 0 &&
    chartForm(widget.widgetType, widget.data.distribution.length) === 'donut'
  );
}

/** The widget a DASHBOARD_WIDGET visual draws: none when the caller may not see it, has hidden it, or the view no longer has it. */
export function widgetOf(
  widgetCode: string | null | undefined,
  view: DashboardView | undefined,
): DashboardWidgetResult | undefined {
  return view === undefined
    ? undefined
    : visibleWidgets(view.widgets).find((widget) => widget.code === widgetCode);
}

/** Whether a section has anything for the caller: what the caller may not see, or what has nothing in it, is not drawn, as before. */
export function sectionShown(
  { section, widgetCode }: Pick<Visual, 'section' | 'widgetCode'>,
  sources: SectionSources,
): boolean {
  switch (section) {
    case undefined:
    case null:
      return false;
    case 'ENTITY_COMPLETION_TABLE':
      return sources.showsCompletion;
    case 'PROJECT_LOCATIONS':
      return (sources.view?.locations.length ?? 0) > 0;
    case 'DASHBOARD_WIDGETS':
      return (
        sources.view !== undefined &&
        !hasNoData(sources.view) &&
        visibleWidgets(sources.view.widgets).length > 0
      );
    case 'DASHBOARD_WIDGET':
      return (
        sources.view !== undefined &&
        !hasNoData(sources.view) &&
        widgetOf(widgetCode, sources.view) !== undefined
      );
    default:
      return (
        sources.insights !== undefined &&
        insightBlockShown(section, sources.insights, sources.showsCompletion)
      );
  }
}
