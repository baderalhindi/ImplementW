import { render, screen } from '@testing-library/react';
import { type ReactElement, useContext, useEffect } from 'react';
import { describe, expect, test } from 'vitest';

import { DonutSizesContext } from './donutSizeContext.ts';
import { DonutSizesProvider } from './DonutSizes.tsx';

// Donuts in visuals of one size (width and height) on a page draw one ring, the least their rooms give (2 Dec 2026; height too, 10 Dec 2026).

function Ring({ id, group, size }: { id: string; group: string; size: number }): ReactElement {
  const sizes = useContext(DonutSizesContext);
  useEffect(() => {
    sizes?.report(id, group, size);
  }, [sizes, id, group, size]);
  return <span data-testid={id}>{String(sizes?.least(group) ?? 'none')}</span>;
}

describe('the rings of a page', () => {
  test('visuals of one size share their least ring; another size keeps its own', () => {
    render(
      <DonutSizesProvider>
        <Ring id="on-plan" group="6x4" size={358} />
        <Ring id="lifecycle" group="6x4" size={318} />
        <Ring id="by-city" group="6x5" size={270} />
      </DonutSizesProvider>,
    );

    expect(screen.getByTestId('on-plan').textContent).toBe('318');
    expect(screen.getByTestId('lifecycle').textContent).toBe('318');
    expect(screen.getByTestId('by-city').textContent).toBe('270');
  });
});
