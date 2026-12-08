import { type VisualType } from './designApi.ts';

// A visual's data boxes (8 Dec 2026), as Power BI's field wells: each type lists the roles it takes, in Power BI's order and with its names — a
// pie or donut its Legend and Values, a column or line chart its X-axis (the grouping) and Y-axis (the values), a bar chart the two the other
// way round, a heatmap its Rows, Columns and Values, a map its Places and Figure, a card its Fields, a gauge its Value (neither is grouped). A table has its Columns
// (ColumnsWell) and draws no boxes from here.

/** What a box holds: the grouping, a heatmap's column field, or the values (figures or fields). */
export type WellRole = 'GROUP' | 'COLUMNS' | 'VALUES';

export type WellLabel =
  | 'dashboards.designer.axisX'
  | 'dashboards.designer.axisY'
  | 'dashboards.designer.wellLegend'
  | 'dashboards.designer.wellValues'
  | 'dashboards.designer.wellValue'
  | 'dashboards.designer.wellFields'
  | 'dashboards.designer.heatmapRows'
  | 'dashboards.designer.heatmapColumns'
  | 'dashboards.designer.mapPlaces'
  | 'dashboards.designer.mapFigure';

export interface DataWell {
  role: WellRole;
  label: WellLabel;
}

const group = (label: WellLabel): DataWell => ({ role: 'GROUP', label });
const values = (label: WellLabel): DataWell => ({ role: 'VALUES', label });

/** The boxes of a type, in order. */
export function wellsOf(type: VisualType): readonly DataWell[] {
  switch (type) {
    case 'PIE':
    case 'DONUT':
      return [group('dashboards.designer.wellLegend'), values('dashboards.designer.wellValues')];
    case 'COLUMN':
    case 'LINE':
      return [group('dashboards.designer.axisX'), values('dashboards.designer.axisY')];
    case 'BAR':
      return [group('dashboards.designer.axisY'), values('dashboards.designer.axisX')];
    case 'HEATMAP':
      return [
        group('dashboards.designer.heatmapRows'),
        { role: 'COLUMNS', label: 'dashboards.designer.heatmapColumns' },
        values('dashboards.designer.wellValues'),
      ];
    case 'MAP':
      return [group('dashboards.designer.mapPlaces'), values('dashboards.designer.mapFigure')];
    case 'CARD':
      return [values('dashboards.designer.wellFields')];
    case 'GAUGE':
      return [values('dashboards.designer.wellValue')];
    default:
      return [values('dashboards.designer.wellValues')];
  }
}
