import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { HoverTipLayer } from './HoverTip.tsx';
import { hintTip, hoverTip } from './hoverTip.ts';

// The one tooltip of every chart and figure (1 Dec 2026): what an element names in data-tip-* is shown beside the pointer.

describe('the hover tooltip', () => {
  test('shows the name, figure and detail of the mark under the pointer, and hides off it', () => {
    render(
      <>
        <HoverTipLayer />
        <span
          data-testid="mark"
          {...hoverTip({ name: 'Late', figure: '11', detail: '6%', color: 'red' })}
        >
          <span data-testid="inside">part of the mark</span>
        </span>
        <span data-testid="plain">no tooltip</span>
      </>,
    );

    fireEvent.pointerMove(screen.getByTestId('inside'), { clientX: 10, clientY: 10 });
    const tip = document.querySelector('.chart-tip');
    expect(tip?.textContent).toBe('Late116%');
    expect(tip?.getAttribute('aria-hidden')).toBe('true');

    fireEvent.pointerMove(screen.getByTestId('plain'), { clientX: 12, clientY: 12 });
    expect(document.querySelector('.chart-tip')).toBeNull();
  });

  test('a hint alone is a one-line tooltip, and no hint gives none', () => {
    expect(hintTip('3 projects')).toEqual({ 'data-tip': '3 projects' });
    expect(hintTip(undefined)).toEqual({});
  });
});
