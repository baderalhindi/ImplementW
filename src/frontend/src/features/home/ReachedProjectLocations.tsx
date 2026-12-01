import { type ReactElement } from 'react';

import { dashboardsApi } from '@/features/dashboards/api/dashboardsApi.ts';
import { type DashboardProjectLocations } from '@/features/dashboards/api/types.ts';
import { ProjectLocations } from '@/features/dashboards/components/ProjectLocations.tsx';
import { useCan } from '@/features/identity-access/permissions/permissions.ts';
import { useApiResource } from '@/shared/api/useApiResource.ts';

/** Where the person's projects are, unless their roles open the Portfolio Dashboard, which shows them its own map. */
async function readReachedLocations(
  signal: AbortSignal,
): Promise<DashboardProjectLocations | null> {
  const catalogue = await dashboardsApi.catalogue(signal);
  return catalogue.some((entry) => entry.code === 'PORTFOLIO')
    ? null
    : dashboardsApi.projectLocations(signal);
}

/**
 * The map of a person's projects for whoever views projects without the Portfolio Dashboard's audience. A region links to the register
 * filtered by it, the one place such a person can narrow to it. Someone with no projects sees nothing.
 */
export function ReachedProjectLocations(): ReactElement | null {
  const viewsProjects = useCan('PROJECT_VIEW');
  return viewsProjects ? <ReachedProjectLocationsMap /> : null;
}

function ReachedProjectLocationsMap(): ReactElement | null {
  const reached = useApiResource(readReachedLocations);
  return reached.data == null ? null : (
    <ProjectLocations
      locations={reached.data.locations}
      places={reached.data.places}
      linkTo={(region) => `/projects?regionItemId=${encodeURIComponent(region)}`}
      map={{ filters: {} }}
    />
  );
}
