import { type ReactElement } from 'react';
import { Link } from 'react-router';

import { useApiResource } from '@/shared/api/useApiResource.ts';
import { useListParams } from '@/shared/api/useListParams.ts';
import { useI18n } from '@/shared/i18n/i18n.ts';
import { FilterBar } from '@/shared/ui/FilterBar.tsx';
import { TextField } from '@/shared/ui/FormFields.tsx';
import { PageHeader } from '@/shared/ui/Layout.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/States.tsx';

import { reportsApi } from './api/reportsApi.ts';
import { type ReportCatalogueEntry } from './api/types.ts';
import { ReportList } from './components/ReportList.tsx';
import { FAMILIES, FAMILY_ORDER, familyOfSlug } from './presentation.ts';
import { reportProblemMessage } from './problems.ts';

// SCR-130 Reports Center (FG-02 §13.1): the reports the person's roles may run — searched by name, code or description
// and narrowed by experience. A catalogue entry shows what the report is for and how to open it, never business data.
// Scheduled reports are not built (reports.md F-7).

function matches(entry: ReportCatalogueEntry, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return true;
  }
  return [
    entry.code,
    entry.name.ar,
    entry.name.en,
    entry.description?.ar ?? '',
    entry.description?.en ?? '',
  ].some((text) => text.toLowerCase().includes(needle));
}

export function ReportsCenterPage(): ReactElement {
  const { t } = useI18n();
  const { params, setFilter, setFilters } = useListParams();
  const query = params.get('q') ?? '';
  const family = familyOfSlug(params.get('family') ?? undefined);
  const catalogue = useApiResource(reportsApi.catalogue);
  const shown = (catalogue.data ?? []).filter(
    (entry) => matches(entry, query) && (family === null || entry.audienceFamily === family),
  );

  return (
    <>
      <PageHeader title={t('reports.center.title')} description={t('reports.center.description')} />
      <FilterBar
        fields={[
          {
            name: 'family',
            label: t('reports.center.family'),
            all: t('reports.center.allFamilies'),
            options: FAMILY_ORDER.map((candidate) => ({
              value: FAMILIES[candidate].slug,
              label: t(FAMILIES[candidate].label),
            })),
          },
        ]}
        values={{ family: family === null ? undefined : FAMILIES[family].slug }}
        onChange={(name, value) => {
          setFilter(name, value ?? '');
        }}
        onClearAll={() => {
          setFilters({ q: '', family: '' });
        }}
        chips={
          query === ''
            ? []
            : [
                {
                  name: 'q',
                  text: t('common.filters.inline', {
                    label: t('reports.center.search'),
                    value: query,
                  }),
                  onRemove: () => {
                    setFilter('q', '');
                  },
                },
              ]
        }
      >
        <form
          className="filters filters--inline"
          aria-label={t('reports.center.searchLabel')}
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <TextField
            label={t('reports.center.search')}
            name="q"
            type="search"
            value={query}
            onChange={(value) => {
              setFilter('q', value, { replace: true });
            }}
          />
        </form>
      </FilterBar>

      {catalogue.loading ? (
        <LoadingState />
      ) : catalogue.error !== null ? (
        <ErrorState
          error={catalogue.error}
          message={reportProblemMessage(catalogue.error, t)}
          onRetry={catalogue.reload}
        />
      ) : (catalogue.data ?? []).length === 0 ? (
        <EmptyState title={t('reports.center.none')} reason="role" />
      ) : shown.length === 0 ? (
        <EmptyState title={t('reports.center.noMatch')} reason="filter" />
      ) : (
        FAMILY_ORDER.filter((candidate) =>
          shown.some((entry) => entry.audienceFamily === candidate),
        ).map((candidate) => (
          <section key={candidate} className="section" aria-labelledby={`family-${candidate}`}>
            <h2 id={`family-${candidate}`}>
              <Link to={`/reports/${FAMILIES[candidate].slug}`}>
                {t(FAMILIES[candidate].label)}
              </Link>
            </h2>
            <ReportList entries={shown.filter((entry) => entry.audienceFamily === candidate)} />
          </section>
        ))
      )}
    </>
  );
}
