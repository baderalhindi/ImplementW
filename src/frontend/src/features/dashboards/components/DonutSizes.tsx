import { type ReactElement, type ReactNode, useCallback, useMemo, useState } from 'react';

import { DonutSizesContext, type DonutSizes } from './donutSizeContext.ts';

/**
 * The rings of a page of visuals (2 Dec 2026: "the On-plan indicator the same size as Projects by lifecycle state"): each donut reports the
 * ring its own room gives it, and donuts in visuals of one width draw the smallest of theirs, so boxes of the same width read alike whatever
 * their height or what a widget's status and footer take from it.
 */
export function DonutSizesProvider({ children }: { children: ReactNode }): ReactElement {
  const [sizes, setSizes] = useState<Readonly<Record<string, { group: string; size: number }>>>({});
  const report = useCallback((id: string, group: string, size: number | null) => {
    setSizes((current) => {
      const known = current[id];
      if (size === null) {
        if (known === undefined) {
          return current;
        }
        const { [id]: _gone, ...rest } = current;
        return rest;
      }
      return known?.group === group && known.size === size
        ? current
        : { ...current, [id]: { group, size } };
    });
  }, []);
  const value = useMemo<DonutSizes>(
    () => ({
      report,
      least: (group) => {
        const inGroup = Object.values(sizes)
          .filter((entry) => entry.group === group)
          .map((entry) => entry.size);
        return inGroup.length === 0 ? undefined : Math.min(...inGroup);
      },
    }),
    [report, sizes],
  );
  return <DonutSizesContext value={value}>{children}</DonutSizesContext>;
}
