import { type ReactElement, useId, useState } from 'react';

import { type ApiResource } from '@/shared/api/useApiResource.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';

import {
  type FieldDescriptor,
  type RankOrder,
  type TableColumn,
  type TableColumnKind,
  type Visual,
} from './designApi.ts';
import { fieldName, sourceName } from './fields.ts';
import { CalculationMenu, FieldGroup, RemoveButton } from './FieldList.tsx';
import {
  addedColumn,
  asColumnTable,
  columnHeading,
  columnId,
  columnName,
  columnsOf,
  freeAggregations,
  MAX_COLUMNS,
  movedColumn,
  rankAfter,
  ranks,
  tableDimensionsFor,
  tableMeasuresFor,
} from './tableColumns.ts';
import { sourceOf } from './recordSources.ts';
import { measureHint } from './visuals.ts';

const DETAILS = 'DETAILS';
const FIGURES = 'FIGURES';

/** One entry the field list offers: what it adds and its words. */
interface Offer {
  kind: TableColumnKind;
  key: string;
  name: string;
  /** A field's type, beside its name for the eye only. */
  hint: string | null;
  /** Where a figure's boxes are ("On-plan indicator"), part of its name: two figures read alike without it. */
  source: string | null;
}

/**
 * A table's Columns (20 Nov 2026, docs/architecture/dashboard-designer-power-table.md), as Power BI's: an ordered list, each column with its
 * calculation ("Don't summarize" groups the rows by it), moved by dragging (12 Dec 2026: no arrows) and removed by its ×; Add column opens the field
 * list (Project details, Portfolio figures, then each data source), searched as the Data panel's; and Show totals. A table saved with measures
 * or field values shows them as columns, and becomes a column table at its first change.
 */
export function ColumnsWell({
  visual,
  fields,
  onChange,
}: {
  visual: Visual;
  fields: ApiResource<FieldDescriptor[]>;
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const id = useId();
  const catalogue = fields.data ?? [];
  const columns = columnsOf(visual, catalogue);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [dragged, setDragged] = useState<number | null>(null);

  const change = (next: TableColumn[]) => {
    // The rank follows its column when columns move, and goes when its column does (12 Dec 2026).
    const rankColumn = rankAfter(columns, next, visual.rankColumn);
    onChange({
      ...asColumnTable(visual, next, catalogue),
      rankColumn,
      rankOrder: rankColumn === null ? null : (visual.rankOrder ?? null),
    });
  };
  const move = (from: number, to: number) => {
    change(movedColumn(columns, from, to));
  };

  const query = search.trim().toLocaleLowerCase();
  const matches = (words: string) => query === '' || words.toLocaleLowerCase().includes(query);
  // A table on Risks offers its risks' project attributes and the risk fields; the Portfolio figures count projects, so not those.
  const source = sourceOf(visual);
  const dimensions = tableDimensionsFor(source);
  const measures = tableMeasuresFor(source);
  const details: Offer[] = dimensions
    .map((key) => ({
      kind: 'DIMENSION' as const,
      key,
      name: columnName({ kind: 'DIMENSION', key }, language),
      hint: null,
      source: null,
    }))
    .filter((offer) => matches(offer.name));
  const figures: Offer[] = measures
    .map((key) => ({
      kind: 'MEASURE' as const,
      key,
      name: columnName({ kind: 'MEASURE', key }, language),
      hint: null,
      source: measureHint(key, t),
    }))
    .filter((offer) => matches(offer.name));
  // A column table is calculated over projects: the fields over time are not offered.
  const offered = catalogue.filter((field) => field.grain === 'PROJECT');
  const sources = [...new Set(offered.map((field) => field.projectionCode))].flatMap((code) => {
    const name = sourceName(code, language);
    const offers: Offer[] = offered
      .filter(
        (field) =>
          field.projectionCode === code &&
          (matches(name) || matches(fieldName(field.key, language)) || matches(field.fieldCode)),
      )
      .map((field) => ({
        kind: 'FIELD',
        key: field.key,
        name: fieldName(field.key, language),
        hint: t(`dashboards.designer.fieldType.${field.type}`),
        source: null,
      }));
    return offers.length === 0 ? [] : [{ code, name, offers }];
  });

  const toggleGroup = (group: string) => {
    setClosed((before) => {
      const next = new Set(before);
      if (!next.delete(group)) {
        next.add(group);
      }
      return next;
    });
  };
  const open = (group: string) => query !== '' || !closed.has(group);
  const offerRows = (offers: Offer[]) =>
    offers.map((offer) => {
      const column = addedColumn(columns, offer.kind, offer.key, catalogue);
      return (
        <li key={`${offer.kind}:${offer.key}`}>
          <button
            type="button"
            className="designer-data__field designer-data__pick"
            disabled={column === null}
            onClick={() => {
              if (column !== null) {
                change([...columns, column]);
              }
            }}
          >
            <span className="designer-data__field-name" dir="auto">
              {offer.name}
            </span>
            {offer.source !== null && <span className="designer-data__type">{offer.source}</span>}
            {offer.hint !== null && (
              <span className="designer-data__type" aria-hidden="true">
                {offer.hint}
              </span>
            )}
          </button>
        </li>
      );
    });
  const chosenOf = (kind: TableColumnKind, keys: readonly string[]) =>
    columns.filter((column) => column.kind === kind && keys.includes(column.key)).length;

  return (
    <fieldset className="field field--group designer-data" aria-describedby={`${id}-hint`}>
      <legend className="field__label">{t('dashboards.designer.columnsLabel')}</legend>
      <p id={`${id}-hint`} className="field__hint">
        {t('dashboards.designer.columnsWellHint', { count: MAX_COLUMNS })}
      </p>
      <ul
        className="designer-data__chosen designer-columns-well"
        role="list"
        aria-label={t('dashboards.designer.columnsLabel')}
      >
        {columns.map((column, index) => {
          const name = columnName(column, language);
          const allowed = freeAggregations(columns, index, catalogue);
          return (
            <li
              key={columnId(column)}
              data-menu-anchor=""
              className={`designer-data__value designer-columns-well__column${
                dragged === index ? ' is-dragging' : ''
              }`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                setDragged(index);
              }}
              onDragOver={(event) => {
                if (dragged !== null) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged !== null) {
                  move(dragged, index);
                }
                setDragged(null);
              }}
              onDragEnd={() => {
                setDragged(null);
              }}
            >
              <span className="designer-columns-well__grip" aria-hidden="true" />
              <span className="designer-data__value-name" dir="auto">
                {name}
              </span>
              {column.aggregation !== null && (
                <span className="designer-data__value-calculation">
                  {t(`dashboards.designer.aggregation.${column.aggregation}`)}
                </span>
              )}
              {column.aggregation !== null && (
                <CalculationMenu
                  label={t('dashboards.designer.columnAggregationLabel', { column: name })}
                  chosen={column.aggregation}
                  options={allowed.flatMap((aggregation) =>
                    aggregation === null
                      ? []
                      : [
                          {
                            value: aggregation,
                            label: t(`dashboards.designer.aggregation.${aggregation}`),
                          },
                        ],
                  )}
                  onChoose={(aggregation) => {
                    change(
                      columns.map((other, at) =>
                        at === index ? { ...other, aggregation } : other,
                      ),
                    );
                  }}
                />
              )}
              <span className="designer-columns-well__actions">
                <RemoveButton
                  label={t('dashboards.designer.removeColumn', { column: name })}
                  disabled={columns.length === 1}
                  onClick={() => {
                    change(columns.filter((_, at) => at !== index));
                  }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      {columns.length >= MAX_COLUMNS && (
        <p className="designer__hint">
          {t('dashboards.designer.columnsFull', { count: MAX_COLUMNS })}
        </p>
      )}
      <button
        type="button"
        className="button designer-data__add"
        aria-expanded={adding}
        aria-controls={`${id}-list`}
        onClick={() => {
          setAdding(!adding);
        }}
      >
        {t('dashboards.designer.addColumn')}
      </button>
      {adding && (
        <div id={`${id}-list`} className="designer-columns-well__add">
          <input
            type="search"
            className="field__input designer-data__search"
            aria-label={t('dashboards.designer.searchFields')}
            placeholder={t('dashboards.designer.searchFields')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <div className="designer-data__list">
            {details.length > 0 && (
              <FieldGroup
                name={t('dashboards.designer.projectDetails')}
                hint={null}
                chosen={chosenOf('DIMENSION', dimensions)}
                open={open(DETAILS)}
                onToggle={() => {
                  toggleGroup(DETAILS);
                }}
              >
                {offerRows(details)}
              </FieldGroup>
            )}
            {figures.length > 0 && (
              <FieldGroup
                name={t('dashboards.designer.portfolioFigures')}
                hint={null}
                chosen={chosenOf('MEASURE', measures)}
                open={open(FIGURES)}
                onToggle={() => {
                  toggleGroup(FIGURES);
                }}
              >
                {offerRows(figures)}
              </FieldGroup>
            )}
            {sources.map((source) => (
              <FieldGroup
                key={source.code}
                name={source.name}
                hint={null}
                chosen={chosenOf(
                  'FIELD',
                  source.offers.map((offer) => offer.key),
                )}
                open={open(source.code)}
                onToggle={() => {
                  toggleGroup(source.code);
                }}
              >
                {offerRows(source.offers)}
              </FieldGroup>
            ))}
            {query !== '' &&
              details.length === 0 &&
              figures.length === 0 &&
              sources.length === 0 && (
                <p className="designer__hint">{t('dashboards.designer.noFieldMatch')}</p>
              )}
          </div>
          {fields.error !== undefined && fields.error !== null && (
            <p className="designer__hint">{t('dashboards.designer.fieldsUnavailable')}</p>
          )}
        </div>
      )}
      <label className="field__checkbox">
        <input
          type="checkbox"
          checked={visual.showTotals !== false}
          onChange={(event) => {
            onChange({
              ...asColumnTable(visual, columns, catalogue),
              showTotals: event.target.checked,
            });
          }}
        />
        {t('dashboards.designer.showTotals')}
      </label>
      <TopRowsField
        id={`${id}-top-rows`}
        columns={columns}
        rows={{
          limit: visual.rowLimit ?? null,
          rankColumn: visual.rankColumn ?? null,
          rankOrder: visual.rankOrder ?? null,
        }}
        onChange={(rows) => {
          onChange({
            ...asColumnTable(visual, columns, catalogue),
            rowLimit: rows.limit,
            rankColumn: rows.rankColumn,
            rankOrder: rows.rankOrder,
          });
        }}
      />
    </fieldset>
  );
}

/** The most rows a table may be limited to, as the API takes it. */
export const MAX_ROW_LIMIT = 500;

/** Which rows a table shows: all (limit null), or its first `limit`, ranked by the figure of its column at `rankColumn` when one is chosen. */
interface TopRows {
  limit: number | null;
  rankColumn: number | null;
  rankOrder: RankOrder | null;
}

const DEFAULT_TOP_ROWS = 10;

/**
 * "Show only the top rows" (12 Dec 2026, as Power BI's Top N): ticked, the table shows its Top (or Bottom) N rows by one of its calculated columns,
 * the first such column at first, 10 rows; "Table order" keeps its first N rows in their grouped order instead. Unticked it shows them all.
 */
function TopRowsField({
  id,
  columns,
  rows,
  onChange,
}: {
  id: string;
  columns: readonly TableColumn[];
  rows: TopRows;
  onChange: (next: TopRows) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const [typed, setTyped] = useState(rows.limit === null ? '' : String(rows.limit));
  const ranked = columns.flatMap((column, at) =>
    ranks(column) ? [{ at, heading: columnHeading(column, language) }] : [],
  );
  const byColumn = ranked.find((option) => option.at === rows.rankColumn);
  const lowest = byColumn !== undefined && rows.rankOrder === 'LOWEST';
  const count = rows.limit ?? DEFAULT_TOP_ROWS;
  const summary =
    byColumn === undefined
      ? t('dashboards.designer.topRowsSummaryTableOrder', { count })
      : t(
          lowest
            ? 'dashboards.designer.topRowsSummaryLowest'
            : 'dashboards.designer.topRowsSummaryHighest',
          { count, column: byColumn.heading },
        );
  const order = (next: RankOrder) => {
    onChange({ ...rows, rankOrder: next === 'LOWEST' ? 'LOWEST' : null });
  };
  return (
    <div className="designer-top-rows">
      <label className="field__checkbox">
        <input
          type="checkbox"
          checked={rows.limit !== null}
          onChange={(event) => {
            if (!event.target.checked) {
              onChange({ limit: null, rankColumn: null, rankOrder: null });
              return;
            }
            const limit = Number(typed) || DEFAULT_TOP_ROWS;
            setTyped(String(limit));
            onChange({ limit, rankColumn: ranked[0]?.at ?? null, rankOrder: null });
          }}
        />
        {t('dashboards.designer.topRows')}
      </label>
      {rows.limit !== null && (
        <div className="designer-top-rows__box" aria-describedby={`${id}-summary`}>
          <span className="designer-top-rows__label" id={`${id}-show`}>
            {t('dashboards.designer.topRowsShow')}
          </span>
          <div className="designer-top-rows__show">
            <div className="designer-toggles" role="group" aria-labelledby={`${id}-show`}>
              <button
                type="button"
                className="designer-toggle"
                aria-pressed={!lowest}
                onClick={() => {
                  order('HIGHEST');
                }}
              >
                {t('dashboards.designer.topRowsTop')}
              </button>
              <button
                type="button"
                className="designer-toggle"
                aria-pressed={lowest}
                disabled={byColumn === undefined}
                onClick={() => {
                  order('LOWEST');
                }}
              >
                {t('dashboards.designer.topRowsBottom')}
              </button>
            </div>
            <input
              id={id}
              className="field__input designer-top-rows__count"
              type="number"
              inputMode="numeric"
              aria-label={t('dashboards.designer.topRowsCount')}
              min={1}
              max={MAX_ROW_LIMIT}
              step={1}
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                const next = Number(event.target.value);
                if (Number.isInteger(next) && next >= 1 && next <= MAX_ROW_LIMIT) {
                  onChange({ ...rows, limit: next });
                }
              }}
            />
          </div>
          <label className="designer-top-rows__label" htmlFor={`${id}-by`}>
            {t('dashboards.designer.topRowsBy')}
          </label>
          <select
            id={`${id}-by`}
            className="field__input"
            value={byColumn === undefined ? '' : String(byColumn.at)}
            onChange={(event) => {
              const at = event.target.value === '' ? null : Number(event.target.value);
              onChange({ ...rows, rankColumn: at, rankOrder: at === null ? null : rows.rankOrder });
            }}
          >
            {ranked.map((option) => (
              <option key={option.at} value={String(option.at)}>
                {option.heading}
              </option>
            ))}
            <option value="">{t('dashboards.designer.topRowsTableOrder')}</option>
          </select>
          <p id={`${id}-summary`} className="field__hint designer-top-rows__summary">
            {summary} {t('dashboards.designer.topRowsRange', { count: MAX_ROW_LIMIT })}
          </p>
        </div>
      )}
    </div>
  );
}
