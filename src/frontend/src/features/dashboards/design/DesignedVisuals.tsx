import { type CSSProperties, type ReactElement, useCallback, useId } from 'react';
import { Link, useSearchParams } from 'react-router';

import { sarExactLabel } from '@/shared/format/money.ts';
import { hoverTip } from '@/shared/ui/hoverTip.ts';
import { useApiResource } from '@/shared/api/useApiResource.ts';
import { type Language, useI18n } from '@/shared/i18n/i18n.ts';
import { EmptyState, LoadingState } from '@/shared/ui/States.tsx';

import { type PortfolioFilters } from '../api/dashboardsApi.ts';
import { type DashboardPlace, type DashboardView } from '../api/types.ts';
import { riskRegisterPath } from '../drillLinks.ts';
import {
  projectCountOf,
  usePortfolioInsights,
  useShowsCompletion,
} from '../insights/insightSections.ts';
import { emptyPortfolioReason, hasNoData } from '../presentation.ts';
import {
  childrenOf,
  containerPlace,
  innerGridPlace,
  isContainer,
  withoutEmptyInnerRows,
} from './containers.ts';
import { designApi, type Measure, type VisualGroup, type VisualResult } from './designApi.ts';
import { VisualBodyBox } from './FitToBox.tsx';
import { onPage, pageFromParam, pagesOf } from './pages.ts';
import { PageTabs } from './PageTabs.tsx';
import { drawsFields, formatFieldValue, valueTypeOf } from './fields.ts';
import { hiddenColumnsOf } from './sectionColumns.ts';
import { SectionBody } from './SectionBody.tsx';
import { drawsDonutWidget, sectionShown, type SectionSources } from './sections.ts';
import {
  countsFollowUp,
  drillPath,
  formatValue,
  gridPlace,
  gridRows,
  measureSource,
  packed,
  placeKey,
  rowsOf,
  shownTitle,
  visualName,
  widenedIntoHidden,
  withoutEmptyRows,
} from './visuals.ts';
import { hasColumns } from './tableColumns.ts';
import { frameOf, isTextBox } from './textBox.ts';
import { TextBoxBody } from './TextBoxBody.tsx';
import { countsEveryRisk } from './riskFields.ts';
import { countsRisks, RiskMatrixContext, useRiskMatrixWhen } from './riskMatrixContext.ts';
import { DonutSizesProvider } from '../components/DonutSizes.tsx';
import { VisualBody } from './VisualBody.tsx';
import { hasWidgetsToSplit, splitWidgets } from './widgetVisuals.ts';

/** The words a card's or gauge's link has: how many records it opens, its figure's count for a figure that counts projects of a kind. */
function drillHint(
  measure: Measure,
  whole: VisualGroup | undefined,
  t: ReturnType<typeof useI18n>['t'],
): string {
  const figure = whole?.values[0] ?? 0;
  if (countsFollowUp(measure)) {
    return t('dashboards.drill.followUp', { count: figure });
  }
  return t('dashboards.drill.projects', {
    count: measureSource(measure) === 'ON_PLAN' ? figure : (whole?.projects ?? 0),
  });
}

/** A figure as its tooltip writes it: an amount in full ("64,605,250,000 SAR"), any other as the card does. */
function fullFigure(
  measure: Measure | undefined,
  value: number,
  t: ReturnType<typeof useI18n>['t'],
): string {
  return measure === 'VALUE_SAR'
    ? sarExactLabel(String(value), t)
    : formatValue(measure ?? 'PROJECTS', value, t);
}

/**
 * Whether a card or gauge draws one value of a project field over the whole (its average, largest, total), grouped by nothing and narrowed by
 * no filter of its own: it is worked out over the projects the register lists under the dashboard's filters, so it opens them.
 */
function isWholeProjectField(visual: VisualResult): boolean {
  return (
    (visual.visualType === 'CARD' || visual.visualType === 'GAUGE') &&
    visual.source !== 'RISKS' &&
    (visual.values?.length ?? 0) === 1 &&
    (visual.groupField ?? null) === null &&
    (visual.filters?.length ?? 0) === 0
  );
}

/** A field value's figure as its tooltip writes it: an amount in full, any other as the card does. */
function fullFieldFigure(
  visual: VisualResult,
  value: number,
  t: ReturnType<typeof useI18n>['t'],
  language: Language,
): string {
  const aggregation = visual.values?.[0]?.aggregation ?? 'COUNT';
  const type = valueTypeOf(visual, 0, []);
  return aggregation !== 'COUNT' && type === 'SAR'
    ? sarExactLabel(String(value), t)
    : formatFieldValue(aggregation, type, value, t, language);
}

/** One visual on the dashboard: its title over its figures. A card's or gauge's title opens the records its figure counts, as a headline card's did. */
function VisualFrame({
  visual,
  filters,
  places,
  place,
}: {
  visual: VisualResult;
  filters: PortfolioFilters;
  /** The dashboard's regions and cities, where a map visual places its figures. */
  places: DashboardPlace[];
  place: CSSProperties;
}): ReactElement {
  const { t, language } = useI18n();
  const title = shownTitle(visual, language);
  const whole = visual.groupBy === 'NONE' ? visual.groups?.[0] : undefined;
  // A count of every risk opens the risk register; a card's or gauge's figure of one project field (its average, largest, total) opens the
  // projects it is worked out over (2 Dec 2026); any other field's value opens nothing: no list filters by it.
  const allRisks = whole !== undefined && countsEveryRisk(visual);
  const projectField = whole !== undefined && isWholeProjectField(visual);
  const href =
    whole === undefined || visual.visualType === 'TABLE'
      ? undefined
      : allRisks
        ? riskRegisterPath(filters)
        : projectField
          ? drillPath('PROJECTS', 'NONE', null, filters)
          : drawsFields(visual)
            ? undefined
            : drillPath(visual.measures[0] ?? 'PROJECTS', 'NONE', null, filters);
  const hint = allRisks
    ? t('dashboards.drill.risks', { count: whole.values[0] ?? 0 })
    : drillHint(projectField ? 'PROJECTS' : (visual.measures[0] ?? 'PROJECTS'), whole, t);
  // A linked card's tooltip names its figure in full, then what it opens (2 Dec 2026), as a card that opens nothing names its figure.
  const lead = whole?.values[0] ?? null;
  const tip = hoverTip({
    name: visualName(visual, language),
    figure:
      lead === null
        ? undefined
        : projectField
          ? fullFieldFigure(visual, lead, t, language)
          : fullFigure(allRisks ? 'PROJECTS' : visual.measures[0], lead, t),
    detail: hint,
  });
  return (
    <section
      className={href === undefined ? 'widget visual' : 'widget visual home__tile--linked'}
      style={place}
      data-visual={visual.visualType}
    >
      {/* A visual with no title (1 Dec 2026) draws no title line: its body takes the room. */}
      {title !== '' && (
        <h3 className="widget__title">
          {href === undefined ? (
            title
          ) : (
            <Link className="home__tile-link" to={href} {...tip}>
              {title}
            </Link>
          )}
        </h3>
      )}
      <VisualBodyBox
        visual={visual}
        label={visualName(visual, language)}
        // A map visual is laid out as the map section is.
        className={
          visual.visualType === 'MAP' ? 'visual__body visual__body--section' : 'visual__body'
        }
      >
        <VisualBody visual={visual} filters={filters} places={places} />
      </VisualBodyBox>
    </section>
  );
}

/** A figure the caller may not see at all, such as the value without the amounts permission: left out, as the value card always was. */
function withheld(visual: VisualResult): boolean {
  return (
    visual.measures.length > 0 &&
    visual.measures.every((measure) => measure === 'VALUE_SAR') &&
    (visual.groups ?? []).every((group) => group.values.every((value) => value === null))
  );
}

/** A section of the dashboard in its design's place, titled as the design names it. */
function SectionFrame({
  visual,
  sources,
  place,
}: {
  visual: VisualResult;
  sources: SectionSources;
  place: CSSProperties;
}): ReactElement | null {
  const { language } = useI18n();
  const titleId = useId();
  // A widget's visual is the region its card was, named by the visual's title.
  const isWidget = visual.section === 'DASHBOARD_WIDGET';
  return visual.section === undefined || visual.section === null ? null : (
    <section
      className={
        isWidget ? 'widget visual visual--section visual--widget' : 'widget visual visual--section'
      }
      style={place}
      aria-labelledby={isWidget ? titleId : undefined}
      data-visual="SECTION"
      data-section-code={visual.section}
    >
      {shownTitle(visual, language) === '' ? (
        <h3 id={titleId} className="visually-hidden">
          {visualName(visual, language)}
        </h3>
      ) : (
        <h3 id={titleId} className="widget__title">
          {shownTitle(visual, language)}
        </h3>
      )}
      <VisualBodyBox
        visual={visual}
        label={visualName(visual, language)}
        className="visual__body visual__body--section"
        {...(drawsDonutWidget(visual, sources.view) ? { fitted: false } : {})}
      >
        <SectionBody
          section={visual.section}
          widgetCode={visual.widgetCode}
          hidden={hiddenColumnsOf(visual)}
          legend={visual.showLegend !== false}
          sources={sources}
        />
      </VisualBodyBox>
    </section>
  );
}

/**
 * A text box on the dashboard: its words only, with no title bar and no card round them, so it reads as text (its title is its accessible
 * name); longer than its visual, it scrolls.
 */
function TextFrame({
  visual,
  place,
}: {
  visual: VisualResult;
  place: CSSProperties;
}): ReactElement {
  const { language } = useI18n();
  const frame = frameOf(visual.text);
  return (
    <section
      className={`visual visual--text${frame.className}`}
      style={{ ...place, ...frame.style }}
      aria-label={visualName(visual, language)}
      data-visual="TEXT"
    >
      <VisualBodyBox
        visual={visual}
        label={visualName(visual, language)}
        className="visual__body visual__body--text"
      >
        <TextBoxBody text={visual.text} />
      </VisualBodyBox>
    </section>
  );
}

/** A visual or a section at `place`: on the dashboard's grid, or on its container's inner grid. */
function PlacedVisual({
  visual,
  filters,
  sources,
  place,
}: {
  visual: VisualResult;
  filters: PortfolioFilters;
  sources: SectionSources;
  place: CSSProperties;
}): ReactElement {
  return visual.visualType === 'SECTION' ? (
    <SectionFrame visual={visual} sources={sources} place={place} />
  ) : isTextBox(visual) ? (
    <TextFrame visual={visual} place={place} />
  ) : (
    <VisualFrame
      visual={visual}
      filters={filters}
      places={sources.view?.places ?? []}
      place={place}
    />
  );
}

/** A container: its frame and title over its visuals, each at its place on the container's inner grid. */
function ContainerFrame({
  container,
  filters,
  sources,
}: {
  container: VisualResult;
  filters: PortfolioFilters;
  sources: SectionSources;
}): ReactElement {
  const { language } = useI18n();
  const titleId = useId();
  return (
    <section
      className="visual-container"
      style={containerPlace(container)}
      aria-labelledby={titleId}
      data-visual="CONTAINER"
    >
      <div className="visual-container__bar">
        {/* A container with no title keeps its bar (its children's grid starts under it) and its name for a screen reader. */}
        <h3
          id={titleId}
          className={
            shownTitle(container, language) === '' ? 'visually-hidden' : 'visual-container__title'
          }
        >
          {visualName(container, language)}
        </h3>
      </div>
      {childrenOf(container).map((child) => (
        // No two children share a place in their container.
        <PlacedVisual
          key={placeKey(child)}
          visual={child}
          filters={filters}
          sources={sources}
          place={innerGridPlace(child)}
        />
      ))}
    </section>
  );
}

/**
 * The Portfolio dashboard as the Portfolio Manager designed it (17 and 18 Nov 2026): every card, chart and section in its design's place, under
 * the dashboard's filters, the saved design or the standard one. What the caller may not see, or what has nothing, is left out and the rest rises
 * into its room. No project in reach reads "no data", never a grid of zeros.
 */
/** The dashboard link's parameter naming the page shown (1 Dec 2026 pages): absent for the first page. */
const PAGE_PARAM = 'page';

export function DesignedVisuals({
  filters,
  view,
  map,
  onClearFilters,
}: {
  filters: PortfolioFilters;
  view: DashboardView;
  map: SectionSources['map'];
  onClearFilters: () => void;
}): ReactElement | null {
  const { t } = useI18n();
  const insights = usePortfolioInsights(filters);
  const showsCompletion = useShowsCompletion();
  // The page shown (1 Dec 2026 pages), kept in the link (`page=n`) so a link opens it.
  const [params, setParams] = useSearchParams();
  const pagePanelId = useId();
  const {
    departmentId,
    externalEntityId,
    classificationItemId,
    regionItemId,
    cityItemId,
    status,
    priorityItemId,
    strategicPortfolioItemId,
    strategicInitiativeItemId,
    period,
  } = filters;
  const design = useApiResource(
    useCallback(
      (signal: AbortSignal) =>
        designApi.get(
          {
            departmentId,
            externalEntityId,
            classificationItemId,
            regionItemId,
            cityItemId,
            status,
            priorityItemId,
            strategicPortfolioItemId,
            strategicInitiativeItemId,
            period,
          },
          signal,
        ),
      [
        departmentId,
        externalEntityId,
        classificationItemId,
        regionItemId,
        cityItemId,
        status,
        priorityItemId,
        strategicPortfolioItemId,
        strategicInitiativeItemId,
        period,
      ],
    ),
    { keepWhileReloading: true },
  );
  // The risk matrix names a risk visual's ratings and levels: read only when the design has one.
  const riskMatrix = useRiskMatrixWhen(countsRisks(design.data?.visuals ?? []));
  if (design.data === undefined || insights.data === undefined) {
    return design.loading || insights.loading ? (
      <LoadingState />
    ) : (
      <p className="state">{t('dashboards.insights.unavailable')}</p>
    );
  }
  // No project in reach: the insights count none, or count nothing the caller may see and the dashboard's own view has no data either.
  const projects = projectCountOf(insights.data);
  if (projects === 0 || (projects === null && hasNoData(view))) {
    const reason = emptyPortfolioReason(filters);
    return (
      <EmptyState
        title={t('dashboards.noData')}
        reason={reason}
        action={
          reason === 'scope'
            ? undefined
            : { label: t('common.filters.clear'), onClick: onClearFilters }
        }
      />
    );
  }
  const sources: SectionSources = { insights: insights.data, view, filters, showsCompletion, map };
  const pages = pagesOf(design.data);
  const page = pageFromParam(params.get(PAGE_PARAM), pages.length);
  const showPage = (number: number) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (number === 1) {
        next.delete(PAGE_PARAM);
      } else {
        next.set(PAGE_PARAM, String(number));
      }
      return next;
    });
  };
  const onThisPage = onPage(design.data.visuals, page);
  // Each visual where the designer placed it; what the caller may not see is left out, and a row it leaves empty is taken out. A design saved
  // with all the widgets in one section draws each widget as its own visual, packed as the designer packs that split.
  const split = hasWidgetsToSplit(onThisPage, view.widgets);
  const isShown = (visual: VisualResult) =>
    // A text box is the designer's words, for everyone.
    isTextBox(visual) ||
    (visual.section === undefined || visual.section === null
      ? visual.groups !== null &&
        !withheld(visual) &&
        // A column table the caller may not see comes back with no table.
        (!hasColumns(visual) || (visual.table !== null && visual.table !== undefined))
      : sectionShown(visual, sources));
  // A container keeps the visuals the caller may see, with the inner rows they leave empty taken out; one with none left is left out.
  const laidOut = splitWidgets(onThisPage, view.widgets, ({ children: _children, ...visual }) => ({
    ...visual,
    groups: [],
  }));
  const visible = laidOut.flatMap((visual) => {
    if (!isContainer(visual)) {
      return isShown(visual) ? [visual] : [];
    }
    const children = childrenOf(visual).filter(isShown);
    return children.length === 0 ? [] : [withoutEmptyInnerRows(visual, children)];
  });
  // The room a left-out visual had goes to the visuals left in its row, then the rows left empty are taken out.
  const hidden = laidOut.filter(
    (visual) => !visible.some((kept) => placeKey(kept) === placeKey(visual)),
  );
  const shown = split ? packed(visible) : withoutEmptyRows(widenedIntoHidden(visible, hidden));
  // With one page there are no tabs, and nothing to show is shown as nothing (as before pages).
  if (pages.length === 1 && shown.length === 0) {
    return null;
  }
  const grid =
    shown.length === 0 ? (
      <p className="state">{t('dashboards.designer.pages.emptyPage')}</p>
    ) : (
      <div className="visual-grid" data-section="designed" style={gridRows(rowsOf(shown))}>
        {shown.map((visual) =>
          // No two visuals share a place, so the place names one.
          isContainer(visual) ? (
            <ContainerFrame
              key={placeKey(visual)}
              container={visual}
              filters={filters}
              sources={sources}
            />
          ) : (
            <PlacedVisual
              key={placeKey(visual)}
              visual={visual}
              filters={filters}
              sources={sources}
              place={gridPlace(visual)}
            />
          ),
        )}
      </div>
    );
  return (
    <RiskMatrixContext value={riskMatrix}>
      <DonutSizesProvider>
        <section className="insights" aria-labelledby="designed-visuals">
          <h2 id="designed-visuals" className="visually-hidden">
            {t('dashboards.insights.headlineLabel')}
          </h2>
          {pages.length > 1 ? (
            <>
              <PageTabs pages={pages} current={page} onSelect={showPage} panelId={pagePanelId} />
              <div
                id={pagePanelId}
                role="tabpanel"
                aria-labelledby={`${pagePanelId}-tab-${String(page)}`}
              >
                {grid}
              </div>
            </>
          ) : (
            grid
          )}
        </section>
      </DonutSizesProvider>
    </RiskMatrixContext>
  );
}
