import { type ReactElement, useId, useState } from 'react';

import { useProjectLookups } from '@/features/projects/useProjectLookups.ts';
import { type ApiResource } from '@/shared/api/useApiResource.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';

import {
  type DateUnit,
  type FieldAggregation,
  type FieldDescriptor,
  type FieldFilter,
  type FieldValue,
  type GroupBy,
  type Measure,
  type Visual,
} from './designApi.ts';
import {
  aggregationsFor,
  dimensionKey,
  drawsFields,
  fieldName,
  filterDimensionsFor,
  filterFieldName,
  filterFieldsFor,
  filterOptions,
  grainOf,
  groupedBy,
  groupFieldsFor,
  groupsByFieldOnly,
  isDateType,
  MAX_FILTER_VALUES,
  MAX_FILTERS,
  MAX_VALUES,
  figureFilters,
  NO_FIELD_DATA,
  onAxes,
  sourceName,
  takesTopRows,
  withFilter,
} from './fields.ts';
import { ColumnsWell } from './ColumnsWell.tsx';
import { useMayDraw } from './designAccess.ts';
import { figuresOf, formatOf, takesFormat, withFormat } from './figureFormat.ts';
import { FigureFormatField } from './FigureFormatField.tsx';
import { type DataWell, wellsOf } from './dataWells.ts';
import { legendFieldsFor, legendOf, takesLegend, withLegend } from './legend.ts';
import { measureField, measuresAsValues, withMeasureFormatsMoved } from './measureFields.ts';
import { CalculationMenu, FieldRow, RemoveButton } from './FieldList.tsx';
import { isRecordsSource } from './recordFields.ts';
import { groupBysOf, sourceOf, takesSource } from './recordSources.ts';
import { withRatingLegend } from './riskFields.ts';
import { useDesignRiskMatrix } from './riskMatrixContext.ts';
import { SourceSelect } from './SourceSelect.tsx';
import { rankFigures, topRowsKind, topRowsOf, withTopRows } from './topRows.ts';
import { TopRowsField } from './TopRowsField.tsx';
import {
  firstGrouping,
  GROUP_BYS,
  MAX_MEASURES,
  measureHint,
  measuresFor,
  withValues,
} from './visuals.ts';

/** What the one-line note says was replaced: the figures, the fields, or the values of the other grain (now, or over time). */
type Replaced = 'figures' | 'fields' | 'byHistory' | 'byCurrent';

const REPLACED_NOTE = {
  figures: 'dashboards.designer.replacedFigures',
  fields: 'dashboards.designer.replacedFields',
  byHistory: 'dashboards.designer.replacedByHistory',
  byCurrent: 'dashboards.designer.replacedByCurrent',
} as const;

/**
 * The selected visual's data, as Power BI's field list offers it (TASK-112): the Portfolio figures and the governed fields by source, searched
 * and ticked; each chosen field's calculation; the grouping, by a project attribute or a status field; and the visual's own filters. A visual
 * draws figures or fields, never both: ticking one kind replaces the other, and the panel says so. A table has its Columns instead (ColumnsWell).
 */
export function DataPanel({
  visual,
  fields,
  projectFields,
  onSourceOpen,
  onChange,
}: {
  visual: Visual;
  /** The catalogue of the visual's source: the projects' fields, or a record source's. */
  fields: ApiResource<FieldDescriptor[]>;
  /** The projects' catalogue, which a visual switched back to Projects starts from. */
  projectFields: readonly FieldDescriptor[];
  /** The Source select was opened: the risk fields are asked for. */
  onSourceOpen: () => void;
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const mayDraw = useMayDraw();
  const source = sourceOf(visual);
  const sourceSelect = takesSource(visual.visualType) ? (
    <SourceSelect
      visual={visual}
      projectFields={projectFields}
      onOpen={onSourceOpen}
      onChange={onChange}
    />
  ) : null;
  const id = useId();
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  // A box of one value shows its picker in place of its chip while another is being chosen.
  const [replacing, setReplacing] = useState(false);
  const type = visual.visualType;
  const catalogue = fields.data ?? [];
  const onFields = drawsFields(visual);
  const values = visual.values ?? [];
  // A chart with a Legend draws one figure, as Power BI's (legend.ts).
  const max = legendOf(visual) !== null ? 1 : onFields ? MAX_VALUES[type] : MAX_MEASURES[type];
  const chosen = onFields ? values.length : visual.measures.length;
  const descriptor = (key: string) => catalogue.find((field) => field.key === key);

  if (type === 'TABLE') {
    // A table's values box is its Columns (Power BI's): what groups the rows and what is calculated in each; its filters as any field visual's.
    return (
      <>
        {sourceSelect}
        <ColumnsWell visual={visual} fields={fields} onChange={onChange} />
        <FiltersEditor visual={visual} catalogue={catalogue} onChange={onChange} />
      </>
    );
  }

  // Only the fields and figures the person's role shows once drawn (12 Dec 2026): a field as the visual would draw it (withValues), a figure alone
  // on the visual's grouping.
  const offered = catalogue.filter((field) => {
    const [aggregation] = aggregationsFor(field, type);
    if (aggregation === undefined) {
      return false;
    }
    if (onFields && field.grain === grainOf(visual, catalogue)) {
      return mayDraw(visual);
    }
    const drawn = withValues(visual, type, [{ field: field.key, aggregation }], catalogue);
    return drawn !== null && mayDraw(drawn);
  });
  // A visual on Risks counts risks: the Portfolio figures, which count projects, are not offered.
  const figures = (source === 'PROJECTS' ? measuresFor(type) : []).filter((measure) =>
    mayDraw({
      ...visual,
      ...NO_FIELD_DATA,
      columnField: null,
      measures: [measure],
      groupBy:
        onFields && visual.groupField !== undefined && visual.groupField !== null
          ? firstGrouping(type)
          : visual.groupBy,
    }),
  );
  const sources = [...new Set(offered.map((field) => field.projectionCode))].map((code) => ({
    code,
    name: sourceName(code, language),
    overTime: offered.some((field) => field.projectionCode === code && field.grain === 'SNAPSHOT'),
    fields: offered.filter((field) => field.projectionCode === code),
  }));

  const pickMeasure = (measure: Measure, on: boolean) => {
    if (onFields) {
      setReplaced('fields');
      onChange({
        ...visual,
        ...NO_FIELD_DATA,
        // Filters apply to the Portfolio figures too (11 Dec 2026): those on projects stay.
        filters: figureFilters(visual, catalogue),
        measures: [measure],
        groupBy:
          visual.groupField === undefined || visual.groupField === null
            ? visual.groupBy
            : firstGrouping(type),
      });
      return;
    }
    setReplaced(null);
    const measures = !on
      ? visual.measures.filter((candidate) => candidate !== measure)
      : max === 1
        ? [measure]
        : [...visual.measures, measure];
    if (measures.length > 0) {
      onChange({ ...visual, measures });
    }
  };

  const pickField = (field: FieldDescriptor, on: boolean) => {
    const [aggregation] = aggregationsFor(field, type);
    if (aggregation === undefined) {
      return;
    }
    const value = { field: field.key, aggregation };
    // A first field, or one of the other grain, starts the values over: the grouping and filters follow the new grain.
    const grain = grainOf(visual, catalogue);
    if (!onFields || field.grain !== grain) {
      const next = withValues(visual, type, [value], catalogue);
      if (next !== null) {
        setReplaced(!onFields ? 'figures' : field.grain === 'SNAPSHOT' ? 'byHistory' : 'byCurrent');
        onChange(next);
      }
      return;
    }
    setReplaced(null);
    const next = !on
      ? values.filter((candidate) => candidate.field !== field.key)
      : max === 1
        ? [value]
        : [...values, value];
    if (next.length > 0) {
      onChange({ ...visual, values: onAxes(type, next) });
    }
  };

  // A figure's number format (13 Dec 2026, figureFormat.ts): the "123" on the chip of each figure that is a number.
  const drawnFigures = figuresOf(visual);
  const formatField = (index: number, name: string) => {
    const figure = drawnFigures[index];
    return figure === undefined || !takesFormat(figure, catalogue) ? null : (
      <FigureFormatField
        name={name}
        choice={formatOf(visual, figure)}
        onChange={(choice) => {
          onChange(withFormat(visual, figure, choice));
        }}
      />
    );
  };

  const setAggregation = (at: number, aggregation: FieldAggregation) => {
    onChange({
      ...visual,
      values: values.map((value, index) => (index === at ? { ...value, aggregation } : value)),
    });
  };

  // The visual's data as Power BI's field wells (8 Dec 2026): a box per role the type takes, named as Power BI names it (dataWells.ts), then the
  // field list that fills the values box, then the visual's filters.
  const wells = wellsOf(type);
  // A line's values on its secondary y-axis are listed in their own box (8 Dec 2026); every other value in the values box.
  const hasSecondary = wells.some((well) => well.role === 'SECONDARY');
  const isSecondary = (value: FieldValue) => hasSecondary && value.secondary === true;
  const primaryCount = values.filter((value) => !isSecondary(value)).length;
  const removeValue = (index: number) => {
    onChange({
      ...visual,
      values: onAxes(
        type,
        values.filter((_, at) => at !== index),
      ),
    });
  };
  // A field value's calculation (11 Dec 2026): the ⌄ on its chip lists what its field and this visual take, as Power BI's.
  const calculation = (value: FieldValue, index: number) => {
    const field = descriptor(value.field);
    const allowed = field === undefined ? [value.aggregation] : aggregationsFor(field, type);
    return (
      <CalculationMenu
        label={t('dashboards.designer.aggregationLabel', {
          field: fieldName(value.field, language),
        })}
        chosen={value.aggregation}
        options={allowed.map((aggregation) => ({
          value: aggregation,
          label: t(`dashboards.designer.aggregation.${aggregation}`),
        }))}
        onChoose={(aggregation) => {
          setAggregation(index, aggregation);
        }}
      />
    );
  };
  // A figure's calculation (14 Dec 2026): Average planned, Average actual and Gap are the average of a field, so their ⌄ lists that field's other
  // calculations; choosing one draws the visual's figures as their fields, the chosen one with its new calculation.
  const measureCalculation = (measure: Measure, index: number) => {
    const value = measureField(measure);
    const field = value === null ? undefined : descriptor(value.field);
    if (
      value === null ||
      field === undefined ||
      measuresAsValues(visual.measures, index, value.aggregation) === null
    ) {
      return null;
    }
    return (
      <CalculationMenu
        label={t('dashboards.designer.aggregationLabel', {
          field: t(`dashboards.designer.measure.${measure}`),
        })}
        chosen={value.aggregation}
        options={aggregationsFor(field, type).map((aggregation) => ({
          value: aggregation,
          label: t(`dashboards.designer.aggregation.${aggregation}`),
        }))}
        onChoose={(aggregation) => {
          const values = measuresAsValues(visual.measures, index, aggregation);
          const next =
            aggregation === value.aggregation || values === null
              ? null
              : withValues(visual, type, values, catalogue);
          if (next !== null) {
            setReplaced(null);
            onChange(withMeasureFormatsMoved(visual, next));
          }
        }}
      />
    );
  };
  // A chip's name and, for a field value, its calculation in force beside it.
  const chipName = (name: string, aggregation: FieldAggregation | null) => (
    <>
      <span className="designer-data__value-name" dir="auto">
        {name}
      </span>
      {aggregation !== null && (
        <span className="designer-data__value-calculation">
          {t(`dashboards.designer.aggregation.${aggregation}`)}
        </span>
      )}
    </>
  );
  // A box of one value shows it as a chip; its × opens the picker to put another in its place (a visual always draws a value).
  const singleChip = (label: string) => {
    const value = onFields ? values[0] : undefined;
    const measure = onFields ? undefined : visual.measures[0];
    const name =
      value !== undefined
        ? fieldName(value.field, language)
        : measure !== undefined
          ? t(`dashboards.designer.measure.${measure}`)
          : null;
    return name === null ? null : (
      <ul className="designer-data__chosen" aria-label={label}>
        <li className="designer-data__value" data-menu-anchor="">
          {chipName(name, value?.aggregation ?? null)}
          {value !== undefined && calculation(value, 0)}
          {measure !== undefined && measureCalculation(measure, 0)}
          {formatField(0, name)}
          <RemoveButton
            label={t('dashboards.designer.replaceValue', { field: name })}
            disabled={false}
            onClick={() => {
              setReplacing(true);
            }}
          />
        </li>
      </ul>
    );
  };
  const valueChips = (secondary: boolean, label: string) => (
    <ul className="designer-data__chosen" aria-label={label}>
      {onFields
        ? values.flatMap((value, index) => {
            if (isSecondary(value) !== secondary) {
              return [];
            }
            const name = fieldName(value.field, language);
            return [
              <li key={value.field} className="designer-data__value" data-menu-anchor="">
                {chipName(name, value.aggregation)}
                {calculation(value, index)}
                {formatField(index, name)}
                <RemoveButton
                  label={t('dashboards.designer.removeValue', { field: name })}
                  // The primary axis keeps one value.
                  disabled={!secondary && primaryCount === 1}
                  onClick={() => {
                    removeValue(index);
                  }}
                />
              </li>,
            ];
          })
        : secondary
          ? []
          : visual.measures.map((measure, index) => {
              const name = t(`dashboards.designer.measure.${measure}`);
              return (
                <li key={measure} className="designer-data__value" data-menu-anchor="">
                  {chipName(name, null)}
                  {measureCalculation(measure, index)}
                  {formatField(index, name)}
                  <RemoveButton
                    label={t('dashboards.designer.removeValue', { field: name })}
                    disabled={visual.measures.length === 1}
                    onClick={() => {
                      pickMeasure(measure, false);
                    }}
                  />
                </li>
              );
            })}
    </ul>
  );
  const chosenValues = valueChips(false, t('dashboards.designer.measuresLabel'));
  // What the secondary axis may take: the line's fields of its grain not drawn yet, while the line has room and no Legend.
  const valueGrain = grainOf(visual, catalogue);
  const secondaryOffered = offered.filter(
    (field) => field.grain === valueGrain && !values.some((value) => value.field === field.key),
  );
  const secondaryRefused = !onFields || values.length >= max || legendOf(visual) !== null;
  const addSecondary = (key: string) => {
    const field = descriptor(key);
    const allowed = field === undefined ? [] : aggregationsFor(field, type);
    // The primary value's calculation where the field takes it (an average beside an average), else the field's first.
    const primary = values.find((value) => !isSecondary(value))?.aggregation;
    const aggregation = primary !== undefined && allowed.includes(primary) ? primary : allowed[0];
    if (aggregation !== undefined) {
      setReplaced(null);
      onChange({ ...visual, values: [...values, { field: key, aggregation, secondary: true }] });
    }
  };
  const box = (well: DataWell): ReactElement => {
    switch (well.role) {
      case 'GROUP':
        return (
          <div key={well.role} className="designer-field-well">
            <GroupBySelect
              label={t(well.label)}
              visual={visual}
              catalogue={catalogue}
              onChange={onChange}
            />
          </div>
        );
      case 'COLUMNS':
        return (
          <div key={well.role} className="designer-field-well">
            <ColumnFieldSelect
              label={t(well.label)}
              visual={visual}
              catalogue={catalogue}
              onChange={onChange}
            />
          </div>
        );
      case 'LEGEND':
        return (
          <div key={well.role} className="designer-field-well">
            <LegendSelect
              label={t(well.label)}
              visual={visual}
              catalogue={catalogue}
              onChange={onChange}
            />
          </div>
        );
      case 'SECONDARY':
        return (
          <fieldset
            key={well.role}
            className="designer-field-well"
            aria-describedby={`${id}-secondary`}
          >
            <legend className="designer-field-well__label">{t(well.label)}</legend>
            <div className="designer-field-well__box">
              {values.some(isSecondary) && valueChips(true, t(well.label))}
              <select
                className="field__input"
                aria-label={t('dashboards.designer.addSecondary')}
                value=""
                disabled={secondaryRefused || secondaryOffered.length === 0}
                onChange={(event) => {
                  addSecondary(event.target.value);
                }}
              >
                <option value="">{t('dashboards.designer.addDataFields')}</option>
                {secondaryOffered.map((field) => (
                  <option key={field.key} value={field.key}>
                    {fieldName(field.key, language)}
                  </option>
                ))}
              </select>
            </div>
            <p id={`${id}-secondary`} className="field__hint">
              {t(
                legendOf(visual) === null
                  ? 'dashboards.designer.secondaryHint'
                  : 'dashboards.designer.secondaryWithLegend',
              )}
            </p>
          </fieldset>
        );
      case 'VALUES':
        return (
          <fieldset
            key={well.role}
            className="designer-field-well"
            aria-describedby={max > 1 ? `${id}-limit` : undefined}
          >
            <legend className="designer-field-well__label">{t(well.label)}</legend>
            <div className="designer-field-well__box">
              {max === 1 && !replacing && singleChip(t(well.label)) !== null ? (
                // A box of one value is its chip, as Power BI's (11 Dec 2026): ⌄ chooses the calculation, × another value in its place.
                singleChip(t(well.label))
              ) : max === 1 ? (
                <ValuePicker
                  label={t(well.label)}
                  chosen={null}
                  figures={figures}
                  sources={sources}
                  taken={() => false}
                  disabled={false}
                  autoFocus={replacing}
                  onDone={() => {
                    setReplacing(false);
                  }}
                  onMeasure={(measure) => {
                    pickMeasure(measure, true);
                  }}
                  onField={(field) => {
                    pickField(field, true);
                  }}
                />
              ) : (
                <>
                  {chosenValues}
                  <ValuePicker
                    label={t('dashboards.designer.addValue', { well: t(well.label) })}
                    chosen={null}
                    figures={figures.filter(
                      (measure) => onFields || !visual.measures.includes(measure),
                    )}
                    sources={sources}
                    taken={(key) => onFields && values.some((value) => value.field === key)}
                    disabled={max > 1 && chosen >= max}
                    onMeasure={(measure) => {
                      pickMeasure(measure, true);
                    }}
                    onField={(field) => {
                      pickField(field, true);
                    }}
                  />
                </>
              )}
            </div>
            {replaced !== null && (
              <p className="designer-data__note" role="status">
                {t(REPLACED_NOTE[replaced])}
              </p>
            )}
            {fields.error !== undefined && fields.error !== null && (
              <p className="designer__hint">{t('dashboards.designer.fieldsUnavailable')}</p>
            )}
            {max > 1 && (
              <p id={`${id}-limit`} className="field__hint">
                {t('dashboards.designer.measuresHint', { count: max })}
              </p>
            )}
          </fieldset>
        );
    }
  };

  return (
    <>
      {sourceSelect}
      <div className="designer-field-wells">{wells.map(box)}</div>
      {/* A visual drawn from groups may show only its top or bottom N, by one of its figures (13 Dec 2026), as a table its rows. */}
      {takesTopRows(visual) && (
        <TopRowsField
          id={`${id}-top-rows`}
          kind={topRowsKind(type)}
          figures={rankFigures(visual)}
          ownOrder={false}
          rows={topRowsOf(visual)}
          onChange={(rows) => {
            onChange(withTopRows(visual, rows));
          }}
        />
      )}
      {/* Every visual filters its projects, whether it draws fields or Portfolio figures (11 Dec 2026). */}
      <FiltersEditor visual={visual} catalogue={catalogue} onChange={onChange} />
    </>
  );
}

/** The fields of a list as a select's option groups: status, yes/no and date fields, each under its heading. */
function FieldOptions({ fields }: { fields: readonly FieldDescriptor[] }): ReactElement {
  const { t, language } = useI18n();
  const kinds = [
    { label: t('dashboards.designer.statusFields'), of: fields.filter((f) => f.type === 'CODE') },
    {
      label: t('dashboards.designer.yesNoFields'),
      of: fields.filter((f) => f.type === 'BOOLEAN'),
    },
    {
      label: t('dashboards.designer.dateFields'),
      of: fields.filter((f) => isDateType(f.type)),
    },
    { label: t('dashboards.designer.itemFields'), of: fields.filter((f) => f.type === 'ITEM') },
  ];
  return (
    <>
      {kinds
        .filter((kind) => kind.of.length > 0)
        .map((kind) => (
          <optgroup key={kind.label} label={kind.label}>
            {kind.of.map((field) => (
              <option key={field.key} value={field.key}>
                {fieldName(field.key, language)}
              </option>
            ))}
          </optgroup>
        ))}
    </>
  );
}

/** A heatmap's columns (22 Nov 2026): a status, yes/no or item field; the rows' field taken swaps the two. */
function ColumnFieldSelect({
  label,
  visual,
  catalogue,
  onChange,
}: {
  label: string;
  visual: Visual;
  catalogue: readonly FieldDescriptor[];
  onChange: (next: Visual) => void;
}): ReactElement {
  const id = useId();
  const axes = groupFieldsFor(grainOf(visual, catalogue), 'HEATMAP', catalogue);
  return (
    <div className="field">
      <label className="designer-field-well__label" htmlFor={`${id}-columns`}>
        {label}
      </label>
      <div className="designer-field-well__box">
        <select
          id={`${id}-columns`}
          className="field__input"
          value={visual.columnField ?? ''}
          disabled={axes.length <= 1}
          onChange={(event) => {
            const chosen = event.target.value;
            onChange({
              ...visual,
              columnField: chosen,
              ...(chosen === visual.groupField ? { groupField: visual.columnField ?? null } : {}),
              // Its names name the old fields' values.
              labels: null,
            });
          }}
        >
          <FieldOptions fields={axes} />
        </select>
      </div>
    </div>
  );
}

/** A chart's Legend (legend.ts): none ("Add data fields here"), or a status, yes/no or item field; a Legend keeps the first figure only. */
function LegendSelect({
  label,
  visual,
  catalogue,
  onChange,
}: {
  label: string;
  visual: Visual;
  catalogue: readonly FieldDescriptor[];
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const offered = legendFieldsFor(catalogue, visual.groupField ?? null);
  return (
    <div className="field">
      <label className="designer-field-well__label" htmlFor={`${id}-legend`}>
        {label}
      </label>
      <div className="designer-field-well__box">
        <select
          id={`${id}-legend`}
          className="field__input"
          aria-describedby={`${id}-legend-hint`}
          value={visual.columnField ?? ''}
          disabled={offered.length === 0}
          onChange={(event) => {
            onChange(withLegend(visual, event.target.value === '' ? null : event.target.value));
          }}
        >
          <option value="">{t('dashboards.designer.addDataFields')}</option>
          <FieldOptions fields={offered} />
        </select>
      </div>
      <p id={`${id}-legend-hint`} className="field__hint">
        {t('dashboards.designer.legendHint')}
      </p>
    </div>
  );
}

/**
 * A values box's picker (9 Dec 2026), as its Legend's: "Add data fields here", then the Portfolio figures and each source's fields the type takes,
 * a figure with its kind beside it; a field already drawn is not offered again. Picked, the value joins the box with its calculation to choose.
 * A box of one value is this select alone, showing the value it holds.
 */
function ValuePicker({
  label,
  chosen,
  figures,
  sources,
  taken,
  disabled,
  autoFocus = false,
  onDone,
  onMeasure,
  onField,
}: {
  label: string;
  /** The value a box of one shows, as an option's value (`measure:` or `field:` and its key); null for a box that adds values. */
  chosen: string | null;
  figures: readonly Measure[];
  sources: readonly {
    code: string;
    name: string;
    overTime: boolean;
    fields: readonly FieldDescriptor[];
  }[];
  taken: (key: string) => boolean;
  disabled: boolean;
  /** Focused when drawn: a box of one's picker opened by its chip's ×. */
  autoFocus?: boolean;
  /** Called when the picker loses focus, whether or not a value was picked. */
  onDone?: () => void;
  onMeasure: (measure: Measure) => void;
  onField: (field: FieldDescriptor) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const MEASURE = 'measure:';
  const FIELD = 'field:';
  const offeredValues = [
    ...figures.map((measure) => `${MEASURE}${measure}`),
    ...sources.flatMap((one) => one.fields.map((field) => `${FIELD}${field.key}`)),
  ];
  return (
    <select
      className="field__input"
      aria-label={label}
      value={chosen ?? ''}
      disabled={disabled}
      // Focus moves to the picker its chip's × opened, in place of the chip.
      autoFocus={autoFocus}
      onBlur={onDone}
      onChange={(event) => {
        onDone?.();
        const chosen = event.target.value;
        if (chosen.startsWith(MEASURE)) {
          onMeasure(chosen.slice(MEASURE.length) as Measure);
          return;
        }
        const field = sources
          .flatMap((one) => one.fields)
          .find((candidate) => `${FIELD}${candidate.key}` === chosen);
        if (field !== undefined) {
          onField(field);
        }
      }}
    >
      {(chosen === null || !offeredValues.includes(chosen)) && (
        // While the catalogue loads, a box of one names its field from the field's key.
        <option value={chosen ?? ''}>
          {chosen === null
            ? t('dashboards.designer.addDataFields')
            : chosen.startsWith(MEASURE)
              ? t(`dashboards.designer.measure.${chosen.slice(MEASURE.length) as Measure}`)
              : fieldName(chosen.slice(FIELD.length), language)}
        </option>
      )}
      {figures.length > 0 && (
        <optgroup label={t('dashboards.designer.portfolioFigures')}>
          {figures.map((measure) => {
            const hint = measureHint(measure, t);
            const name = t(`dashboards.designer.measure.${measure}`);
            return (
              <option key={measure} value={`${MEASURE}${measure}`}>
                {hint === null ? name : `${name} · ${hint}`}
              </option>
            );
          })}
        </optgroup>
      )}
      {sources.map((one) => {
        const open = one.fields.filter((field) => !taken(field.key));
        return open.length === 0 ? null : (
          <optgroup
            key={one.code}
            label={one.overTime ? `${one.name} · ${t('dashboards.designer.overTime')}` : one.name}
          >
            {open.map((field) => (
              <option key={field.key} value={`${FIELD}${field.key}`}>
                {fieldName(field.key, language)}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}

const DATE_UNITS: readonly DateUnit[] = ['YEAR', 'MONTH'];

/**
 * Group by: the project attributes the type takes, then, for a visual drawing fields, the status, yes/no and date fields of its grain; a date
 * field with a Year/Month select beside it. A line, and a visual over time, groups by its fields only.
 */
function GroupBySelect({
  label,
  visual,
  catalogue,
  onChange,
}: {
  label: string;
  visual: Visual;
  catalogue: readonly FieldDescriptor[];
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const grain = grainOf(visual, catalogue);
  const mayDraw = useMayDraw();
  const fieldsOnly = groupsByFieldOnly(visual.visualType, grain);
  const groupField = visual.groupField ?? null;
  // Only the groupings the person's role shows (12 Dec 2026), and the one chosen; a field grouping is an ungrouped visual's.
  const groupings = (fieldsOnly ? [] : groupBysOf(visual.visualType, sourceOf(visual))).filter(
    (groupBy) =>
      (groupField === null && groupBy === visual.groupBy) ||
      mayDraw({ ...visual, groupBy, groupField: null }),
  );
  const groupFields =
    drawsFields(visual) && (groupField !== null || mayDraw({ ...visual, groupBy: 'NONE' }))
      ? groupFieldsFor(grain, visual.visualType, catalogue)
      : [];
  const dateField =
    groupField !== null &&
    groupFields.some((field) => field.key === groupField && isDateType(field.type));
  const attributes = groupings.map((groupBy) => (
    <option key={groupBy} value={groupBy}>
      {t(`dashboards.designer.groupBy.${groupBy}`)}
    </option>
  ));
  return (
    <div className="field">
      <label className="designer-field-well__label" htmlFor={`${id}-group`}>
        {label}
      </label>
      <div
        className={
          dateField
            ? 'designer-field-well__box designer-data__group-by'
            : 'designer-field-well__box'
        }
      >
        <select
          id={`${id}-group`}
          className="field__input"
          value={groupField ?? visual.groupBy}
          disabled={groupings.length + groupFields.length <= 1}
          onChange={(event) => {
            const chosen = event.target.value;
            onChange(
              (GROUP_BYS as readonly string[]).includes(chosen)
                ? {
                    ...visual,
                    groupBy: chosen as GroupBy,
                    groupField: null,
                    groupDateUnit: null,
                  }
                : withRatingLegend({
                    ...visual,
                    groupBy: 'NONE',
                    ...groupedBy(visual, chosen, catalogue),
                    // A heatmap's rows taking its columns' field swap the two; its names, of the old fields' values, go.
                    ...(visual.visualType === 'HEATMAP' && chosen === visual.columnField
                      ? { columnField: visual.groupField ?? null }
                      : {}),
                    ...(visual.visualType === 'HEATMAP' ? { labels: null } : {}),
                    // A chart grouped by its Legend's field loses the Legend (legend.ts).
                    ...(takesLegend(visual.visualType) && chosen === visual.columnField
                      ? { columnField: null, legendColors: null }
                      : {}),
                  }),
            );
          }}
        >
          {groupFields.length === 0 ? (
            attributes
          ) : (
            <>
              {attributes.length > 0 && (
                <optgroup label={t('dashboards.designer.projectAttributes')}>{attributes}</optgroup>
              )}
              <FieldOptions fields={groupFields} />
            </>
          )}
        </select>
        {dateField && (
          <select
            className="field__input designer-data__unit"
            aria-label={t('dashboards.designer.dateUnitLabel')}
            value={visual.groupDateUnit ?? 'MONTH'}
            onChange={(event) => {
              onChange({ ...visual, groupDateUnit: event.target.value as DateUnit });
            }}
          >
            {DATE_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {t(`dashboards.designer.dateUnit.${unit}`)}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/**
 * The visual's own filters: each a status field or a project attribute and the values a project must have one of. A filter being added is
 * kept here until its first value is ticked, so the design never holds a filter with none.
 */
function FiltersEditor({
  visual,
  catalogue,
  onChange,
}: {
  visual: Visual;
  catalogue: readonly FieldDescriptor[];
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const lookups = useProjectLookups();
  const riskMatrix = useDesignRiskMatrix();
  const id = useId();
  const grain = grainOf(visual, catalogue);
  // The filter being added: null while none is, '' while its field is being picked, then the field until its first value is ticked.
  const [adding, setAdding] = useState<string | null>(null);
  const filters = visual.filters ?? [];
  const used = new Set(filters.map((filter) => filter.field));
  const testable = filterFieldsFor(grain, catalogue).filter((field) => !used.has(field.key));
  const dimensions = filterDimensionsFor(sourceOf(visual)).filter(
    (dimension) => !used.has(dimensionKey(dimension)),
  );
  const change = (next: FieldFilter[]) => {
    onChange({ ...visual, filters: next.length === 0 ? null : next });
  };

  const records = sourceOf(visual);
  return (
    <fieldset className="field field--group designer-data" aria-describedby={`${id}-hint`}>
      <legend className="field__label">{t('dashboards.designer.filtersLabel')}</legend>
      <p id={`${id}-hint`} className="field__hint">
        {t(
          isRecordsSource(records)
            ? `dashboards.designer.filtersHintRecords.${records}`
            : 'dashboards.designer.filtersHint',
          { count: MAX_FILTERS },
        )}
      </p>
      {filters.map((filter, at) => (
        <FilterValues
          key={filter.field}
          field={filter.field}
          chosen={filter.values}
          options={filterOptions(filter.field, catalogue, lookups, language, t, riskMatrix)}
          onChange={(chosen) => {
            change(withFilter(filters, at, { ...filter, values: chosen }));
          }}
          onRemove={() => {
            change(withFilter(filters, at, null));
          }}
        />
      ))}
      {adding !== null && adding !== '' && (
        <FilterValues
          field={adding}
          chosen={[]}
          options={filterOptions(adding, catalogue, lookups, language, t, riskMatrix)}
          onChange={(chosen) => {
            setAdding(null);
            change([...filters, { field: adding, values: chosen }]);
          }}
          onRemove={() => {
            setAdding(null);
          }}
        />
      )}
      {adding === '' && (
        <div className="designer-data__filter-pick">
          <select
            className="field__input"
            aria-label={t('dashboards.designer.filterField')}
            value=""
            onChange={(event) => {
              setAdding(event.target.value);
            }}
          >
            <option value="">{t('dashboards.designer.chooseFilterField')}</option>
            <optgroup label={t('dashboards.designer.projectAttributes')}>
              {dimensions.map((dimension) => (
                <option key={dimension} value={dimensionKey(dimension)}>
                  {t(`dashboards.designer.groupBy.${dimension}`)}
                </option>
              ))}
            </optgroup>
            <FieldOptions fields={testable} />
          </select>
          <RemoveButton
            label={t('dashboards.designer.cancelFilter')}
            disabled={false}
            onClick={() => {
              setAdding(null);
            }}
          />
        </div>
      )}
      {adding === null && filters.length < MAX_FILTERS && (
        <button
          type="button"
          className="button designer-data__add"
          onClick={() => {
            setAdding('');
          }}
        >
          {t('dashboards.designer.addFilter')}
        </button>
      )}
    </fieldset>
  );
}

/** One filter: its subject, the values to tick (up to twenty), and its removal by its ×; with nothing ticked it stays and filters nothing (12 Dec 2026). */
function FilterValues({
  field,
  chosen,
  options,
  onChange,
  onRemove,
}: {
  field: string;
  chosen: readonly string[];
  options: { value: string; label: string }[];
  onChange: (chosen: string[]) => void;
  onRemove: () => void;
}): ReactElement {
  const { t, language } = useI18n();
  const name = filterFieldName(field, language);
  const full = chosen.length >= MAX_FILTER_VALUES;
  return (
    <div className="designer-data__filter">
      <div className="designer-data__filter-head">
        <span className="designer-data__value-name" dir="auto">
          {name}
        </span>
        <RemoveButton
          label={t('dashboards.designer.removeFilter', { field: name })}
          disabled={false}
          onClick={onRemove}
        />
      </div>
      {options.length === 0 ? (
        <p className="designer__hint">{t('dashboards.designer.filterNoValues')}</p>
      ) : (
        <ul className="designer-data__fields designer-data__filter-values" aria-label={name}>
          {options.map((option) => {
            const checked = chosen.includes(option.value);
            return (
              <FieldRow
                key={option.value}
                name={option.label}
                hint={null}
                checked={checked}
                disabled={!checked && full}
                onChange={(on) => {
                  onChange(
                    on
                      ? [...chosen, option.value]
                      : chosen.filter((value) => value !== option.value),
                  );
                }}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
