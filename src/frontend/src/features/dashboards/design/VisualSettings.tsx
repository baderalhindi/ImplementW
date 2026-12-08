import { Fragment, type ReactElement, useId, useState } from 'react';

import { type ApiResource } from '@/shared/api/useApiResource.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';

import { AxesFormat } from './AxesFormat.tsx';
import { takesAxes } from './axes.ts';
import { boxesContainer, isBoxSection } from './boxSections.ts';
import { DataPanel } from './DataPanel.tsx';
import {
  type FieldDescriptor,
  type LegendPosition,
  type Visual,
  type VisualType,
} from './designApi.ts';
import {
  hiddenColumnsOf,
  isLastShown,
  isTableSection,
  type SectionColumn,
  sectionTables,
  withColumnShown,
} from './sectionColumns.ts';
import {
  axisField,
  axisValues,
  type HeatmapAxis,
  heatmapLabel,
  withHeatmapLabel,
} from './heatmap.ts';
import { fieldName } from './fields.ts';
import { legendOf } from './legend.ts';
import { LEGEND_POSITIONS } from './legendPosition.ts';
import { mapOptionsOf } from './mapVisual.ts';
import { isEditableSection, madeEditable } from './tableColumns.ts';
import { TextBoxSettings } from './TextBoxSettings.tsx';
import { sourceOf, typesFor } from './recordSources.ts';
import { asLine, MAX_HEIGHT, retitled, tenth, withType } from './visuals.ts';

/** The sizes a visual may take where it is: a container's least size, and a child's columns (its container's width). */
export interface SizeBounds {
  minWidth: number;
  minHeight: number;
  maxWidth: number;
}

/**
 * A size in columns or rows: a decimal with one decimal place (20 Nov 2026), from `min` to `max`. While it has the focus it shows what is being
 * typed ("4." on the way to "4.5"), and each value that is whole or has one decimal within the range is applied as it is typed; on leaving it,
 * it shows the size the visual took.
 */
function SizeInput({
  id,
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}): ReactElement {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="field__input"
        type="number"
        inputMode="decimal"
        step={0.1}
        min={min}
        max={max}
        aria-describedby={`${id}-hint`}
        value={typed ?? String(value)}
        onChange={(event) => {
          const text = event.target.value;
          setTyped(text);
          const size = Number(text);
          if (text !== '' && tenth(size) === size && size >= min && size <= max) {
            onChange(size);
          }
        }}
        onBlur={() => {
          setTyped(null);
        }}
      />
      <p id={`${id}-hint`} className="field__hint">
        {hint}
      </p>
    </div>
  );
}

/**
 * A table section's columns (20 Nov 2026, docs/architecture/dashboard-designer-table-columns.md): each ticked is shown, in the table's own
 * words; the first column is always shown and not listed, and the last ticked one may not be unticked. The sector's two tables are listed apart.
 */
function ColumnChoice({
  visual,
  onChange,
}: {
  visual: Visual;
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const hidden = hiddenColumnsOf(visual);
  const tables = sectionTables(visual.section);
  const boxes = (columns: readonly SectionColumn[]) =>
    columns.map((column) => (
      <label key={column.code} className="field__checkbox">
        <input
          type="checkbox"
          checked={!hidden.has(column.code)}
          disabled={isLastShown(visual, column.code)}
          onChange={(event) => {
            onChange(withColumnShown(visual, column.code, event.target.checked));
          }}
        />
        {t(column.label)}
      </label>
    ));
  return (
    <fieldset className="field field--group designer-well" aria-describedby={`${id}-hint`}>
      <legend className="field__label designer-well__label">
        {t('dashboards.designer.columns')}
      </legend>
      <p id={`${id}-hint`} className="field__hint">
        {t('dashboards.designer.columnsHint')}
      </p>
      {tables.map((table) =>
        table.caption === null ? (
          <Fragment key="columns">{boxes(table.columns)}</Fragment>
        ) : (
          <fieldset key={table.caption} className="designer-columns">
            <legend className="designer-columns__legend">{t(table.caption)}</legend>
            {boxes(table.columns)}
          </fieldset>
        ),
      )}
    </fieldset>
  );
}

/** A map's options (docs/architecture/dashboard-designer-map-visual.md): the list beside the map, and the figure on each marker. */
function MapOptionsChoice({
  visual,
  onChange,
}: {
  visual: Visual;
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t } = useI18n();
  const options = mapOptionsOf(visual);
  return (
    <fieldset className="field field--group designer-well">
      <legend className="field__label designer-well__label">
        {t('dashboards.designer.mapOptions')}
      </legend>
      <label className="field__checkbox">
        <input
          type="checkbox"
          checked={options.showList}
          onChange={(event) => {
            onChange({ ...visual, map: { ...options, showList: event.target.checked } });
          }}
        />
        {t('dashboards.designer.mapShowList')}
      </label>
      <label className="field__checkbox">
        <input
          type="checkbox"
          checked={options.showCounts}
          onChange={(event) => {
            onChange({ ...visual, map: { ...options, showCounts: event.target.checked } });
          }}
        />
        {t('dashboards.designer.mapShowCounts')}
      </label>
    </fieldset>
  );
}

/**
 * A heatmap's names for its rows' and columns' values (24 Nov 2026, as the risk methodology guide names its levels: "(5) مُرجّح", "(1) ضئيل"): each value
 * of each axis's field with its Arabic and English name, as the visual shows it now (its own, else the guide's). A value both of whose names are
 * cleared goes back to its default. An item field lists no values, so it has none to name.
 */
function HeatmapNames({
  visual,
  fields,
  onChange,
}: {
  visual: Visual;
  fields: readonly FieldDescriptor[];
  onChange: (next: Visual) => void;
}): ReactElement {
  const { t, language } = useI18n();
  const axes: HeatmapAxis[] = ['rows', 'columns'];
  return (
    <>
      {axes.map((axis) => {
        const key = axisField(visual, axis);
        const field = fields.find((candidate) => candidate.key === key);
        const values = axisValues(field);
        const fieldTitle = key === null ? '' : fieldName(key, language);
        const heading = t(
          axis === 'rows'
            ? 'dashboards.designer.heatmapRowNames'
            : 'dashboards.designer.heatmapColumnNames',
          { field: fieldTitle },
        );
        return (
          <fieldset key={axis} className="field field--group designer-well heatmap-names">
            <legend className="field__label designer-well__label">{heading}</legend>
            {values.length === 0 ? (
              <p className="field__hint">{t('dashboards.designer.heatmapNamesNone')}</p>
            ) : (
              <ul className="heatmap-names__list">
                {values.map((value) => {
                  const shown = heatmapLabel(visual, axis, value) ?? { ar: '', en: '' };
                  const set = (next: { ar: string; en: string }) => {
                    if (next.ar.trim() === '' && next.en.trim() === '') {
                      onChange({
                        ...visual,
                        labels: visual.labels
                          ? {
                              ...visual.labels,
                              [axis]: visual.labels[axis].filter((entry) => entry.key !== value),
                            }
                          : null,
                      });
                      return;
                    }
                    onChange(withHeatmapLabel(visual, axis, value, next));
                  };
                  return (
                    <li key={value} className="heatmap-names__value">
                      <span className="heatmap-names__key">({value})</span>
                      <input
                        className="field__input"
                        dir="rtl"
                        lang="ar"
                        aria-label={t('dashboards.designer.heatmapNameAr', {
                          field: fieldTitle,
                          value,
                        })}
                        value={shown.ar}
                        onChange={(event) => {
                          set({ ...shown, ar: event.target.value });
                        }}
                      />
                      <input
                        className="field__input"
                        dir="ltr"
                        lang="en"
                        aria-label={t('dashboards.designer.heatmapNameEn', {
                          field: fieldTitle,
                          value,
                        })}
                        value={shown.en}
                        onChange={(event) => {
                          set({ ...shown, en: event.target.value });
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        );
      })}
    </>
  );
}

/**
 * Make editable (20 Nov 2026, docs/architecture/dashboard-designer-power-table.md): the table section becomes a table visual with the same
 * columns, at the same place, size and titles, whose columns and calculations can then be changed; a box section becomes a container of a card
 * per box (dashboard-designer-box-sections.md). An unsaved change as any other.
 */
function MakeEditable({
  hint,
  sectorSpend,
  onClick,
}: {
  hint: 'dashboards.designer.makeEditableHint' | 'dashboards.designer.makeEditableBoxesHint';
  sectorSpend: boolean;
  onClick: () => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="field designer-make-editable">
      <button type="button" className="button" aria-describedby={id} onClick={onClick}>
        {t('dashboards.designer.makeEditable')}
      </button>
      <p id={id} className="field__hint">
        {t(hint)}
        {sectorSpend && <> {t('dashboards.designer.makeEditableSectorSpend')}</>}
      </p>
    </div>
  );
}

/**
 * A visual's legend: a pie's or donut's shown or hidden (1 Dec 2026), the ring alone filling its box when hidden, each value named on hover; and
 * where it goes (9 Dec 2026, as Power BI's legend position): Auto, the place that draws the chart largest, or over, under, left or right of it.
 * A column, bar or line chart's legend is always shown, so it has the position only.
 */
function LegendChoice({
  visual,
  onChange,
  toggles,
}: {
  visual: Visual;
  onChange: (next: Visual) => void;
  /** Whether the legend can be hidden: a pie's, a donut's, a widget's donut. */
  toggles: boolean;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  const shown = !toggles || visual.showLegend !== false;
  return (
    <fieldset className="field field--group designer-well">
      <legend className="field__label designer-well__label">
        {t('dashboards.designer.legend')}
      </legend>
      {toggles && (
        <label className="field__checkbox">
          <input
            type="checkbox"
            checked={shown}
            onChange={(event) => {
              onChange({ ...visual, showLegend: event.target.checked ? null : false });
            }}
          />
          {t('dashboards.designer.showLegend')}
        </label>
      )}
      {shown && (
        <div className="field">
          <label className="field__label" htmlFor={`${id}-legend-position`}>
            {t('dashboards.designer.legendPosition')}
          </label>
          <select
            id={`${id}-legend-position`}
            className="field__input"
            value={visual.legendPosition ?? 'AUTO'}
            onChange={(event) => {
              const position = event.target.value;
              onChange({
                ...visual,
                legendPosition: position === 'AUTO' ? null : (position as LegendPosition),
              });
            }}
          >
            <option value="AUTO">{t('dashboards.designer.legendPositionAuto')}</option>
            {LEGEND_POSITIONS.map((position) => (
              <option key={position} value={position}>
                {t(`dashboards.designer.legendPosition${position}`)}
              </option>
            ))}
          </select>
        </div>
      )}
    </fieldset>
  );
}

/**
 * The selected visual's settings: its titles, type, data (DataPanel: values, grouping and filters), a chart's axes (AxesFormat) and size. Only what the type takes is offered, so whatever is chosen
 * saves; a size that would cover another visual is refused by the designer, which says so. A container has its titles and size only; a text
 * box its titles, words and their look (TextBoxSettings), and size; a map its data, places and filters (DataPanel) and its options, no type.
 */
export function VisualSettings({
  visual,
  fields,
  projectFields,
  onSourceOpen,
  bounds,
  textRefused,
  drawsDonut = false,
  onChange,
  onReplace,
  onDuplicate,
  onRemove,
}: {
  visual: Visual;
  /** Whether a widget section draws its widget as a donut, which then takes the legend switch as a designed donut does (2 Dec 2026). */
  drawsDonut?: boolean;
  /** The catalogue of the visual's source (recordSources.ts). */
  fields: ApiResource<FieldDescriptor[]>;
  /** The projects' catalogue, which a visual switched back to Projects starts from. */
  projectFields: readonly FieldDescriptor[];
  /** The Source select was opened: the risk fields are asked for. */
  onSourceOpen: () => void;
  bounds: SizeBounds;
  /** What the API refused in a text box's words, by language. */
  textRefused?: Partial<Record<'ar' | 'en', string>> | undefined;
  onChange: (next: Visual) => void;
  /** Replaces the visual by another, children included: a box section made a container; absent where that cannot go (inside a container). */
  onReplace?: ((next: Visual) => void) | undefined;
  onDuplicate: () => void;
  onRemove: () => void;
}): ReactElement {
  const { t } = useI18n();
  const id = useId();
  // A section shows the dashboard's own figures: only its titles and size are the designer's.
  const isSection = visual.visualType === 'SECTION';
  const isTable = isSection && isTableSection(visual.section);
  const isContainer = visual.visualType === 'CONTAINER';
  // A text box has its words, not data: its titles are its name.
  const isText = visual.visualType === 'TEXT';
  // A map is a map: it changes its figure, places, filters and options, not its type.
  const isMap = visual.visualType === 'MAP';
  // A change of type, values or grouping renames the visual while its titles are still the automatic ones.
  const change = (next: Visual) => {
    onChange(retitled(visual, next));
  };

  return (
    <div className="form designer__form">
      <div className="field">
        <label className="field__label" htmlFor={`${id}-ar`}>
          {t('dashboards.designer.titleAr')}
        </label>
        <input
          id={`${id}-ar`}
          className="field__input"
          dir="rtl"
          lang="ar"
          maxLength={100}
          value={visual.title.ar}
          onChange={(event) => {
            onChange({ ...visual, title: { ...visual.title, ar: event.target.value } });
          }}
        />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-en`}>
          {t('dashboards.designer.titleEn')}
        </label>
        <input
          id={`${id}-en`}
          className="field__input"
          dir="ltr"
          lang="en"
          maxLength={100}
          value={visual.title.en}
          onChange={(event) => {
            onChange({ ...visual, title: { ...visual.title, en: event.target.value } });
          }}
        />
      </div>
      <p className="designer__hint">{t('dashboards.designer.titleOptional')}</p>
      {isContainer ? (
        <p className="designer__hint">{t('dashboards.designer.containerSettings')}</p>
      ) : isText ? (
        <TextBoxSettings
          text={visual.text}
          {...(textRefused === undefined ? {} : { refused: textRefused })}
          onChange={(text) => {
            onChange({ ...visual, text });
          }}
        />
      ) : isSection ? (
        <>
          <p className="designer__hint">
            {t(
              visual.section === 'DASHBOARD_WIDGET'
                ? 'dashboards.designer.widgetSettings'
                : isTable
                  ? 'dashboards.designer.tableSectionSettings'
                  : 'dashboards.designer.sectionSettings',
            )}
          </p>
          {drawsDonut && <LegendChoice visual={visual} onChange={onChange} toggles />}
          {isBoxSection(visual.section) && onReplace !== undefined && (
            <MakeEditable
              hint="dashboards.designer.makeEditableBoxesHint"
              sectorSpend={false}
              onClick={() => {
                onReplace(boxesContainer(visual));
              }}
            />
          )}
          {isEditableSection(visual.section) && (
            <MakeEditable
              hint="dashboards.designer.makeEditableHint"
              sectorSpend={visual.section === 'SECTOR_TABLE'}
              onClick={() => {
                onChange(madeEditable(visual, hiddenColumnsOf(visual)));
              }}
            />
          )}
          {isTable && <ColumnChoice visual={visual} onChange={onChange} />}
        </>
      ) : (
        <>
          {!isMap && (
            <div className="field">
              <label className="field__label" htmlFor={`${id}-type`}>
                {t('dashboards.designer.typeLabel')}
              </label>
              <select
                id={`${id}-type`}
                className="field__input"
                value={visual.visualType}
                onChange={(event) => {
                  change(withType(visual, event.target.value as VisualType, fields.data ?? []));
                }}
              >
                {/* A visual on Risks takes the types that count risks; any other is not listed. */}
                {typesFor(sourceOf(visual)).map((type) => (
                  <option
                    key={type}
                    value={type}
                    // A line draws fields only: it is offered once the catalogue gives it one.
                    disabled={
                      type === 'LINE' &&
                      visual.visualType !== 'LINE' &&
                      asLine(visual, fields.data ?? []) === null
                    }
                  >
                    {t(`dashboards.designer.type.${type}`)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <DataPanel
            visual={visual}
            fields={fields}
            projectFields={projectFields}
            onSourceOpen={onSourceOpen}
            onChange={change}
          />
          {isMap && <MapOptionsChoice visual={visual} onChange={onChange} />}
          {(visual.visualType === 'PIE' || visual.visualType === 'DONUT') && (
            <LegendChoice visual={visual} onChange={onChange} toggles />
          )}
          {/* A column or line chart always names its values; a bar chart only when split by its Legend. */}
          {(visual.visualType === 'COLUMN' ||
            visual.visualType === 'LINE' ||
            legendOf(visual) !== null) && (
            <LegendChoice visual={visual} onChange={onChange} toggles={false} />
          )}
          {visual.visualType === 'HEATMAP' && (
            <HeatmapNames visual={visual} fields={fields.data ?? []} onChange={onChange} />
          )}
          {takesAxes(visual.visualType) && <AxesFormat visual={visual} onChange={onChange} />}
        </>
      )}
      <div className="designer__size">
        <SizeInput
          id={`${id}-width`}
          label={t('dashboards.designer.width')}
          hint={t('dashboards.designer.widthHint', { count: bounds.maxWidth })}
          value={visual.layoutWidth}
          min={bounds.minWidth}
          max={bounds.maxWidth}
          onChange={(width) => {
            onChange({ ...visual, layoutWidth: width });
          }}
        />
        <SizeInput
          id={`${id}-height`}
          label={t('dashboards.designer.height')}
          hint={t('dashboards.designer.heightHint', { count: MAX_HEIGHT })}
          value={visual.layoutHeight}
          min={bounds.minHeight}
          max={MAX_HEIGHT}
          onChange={(height) => {
            onChange({ ...visual, layoutHeight: height });
          }}
        />
      </div>
      {isContainer && (
        <p className="designer__hint">{t('dashboards.designer.containerSizeHint')}</p>
      )}
      <div className="form__actions">
        {!isSection && !isContainer && (
          <button type="button" className="button" onClick={onDuplicate}>
            {t('dashboards.designer.duplicate')}
          </button>
        )}
        <button type="button" className="button button--danger" onClick={onRemove}>
          {t(
            isContainer
              ? 'dashboards.designer.removeContainer'
              : isSection
                ? 'dashboards.designer.removeSection'
                : 'dashboards.designer.remove',
          )}
        </button>
      </div>
    </div>
  );
}
