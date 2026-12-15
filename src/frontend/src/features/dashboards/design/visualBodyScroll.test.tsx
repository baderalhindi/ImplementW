import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { type VisualType } from './designApi.ts';
import { VisualBodyBox } from './FitToBox.tsx';

// Stage QA F-01 (axe scrollable-region-focusable, WCAG 2.1.1): a visual body that scrolls is a named region in the tab order, so the
// keyboard can scroll it; one that fits stays out of the tab order. jsdom lays out nothing, so the sizes are stubbed.

function stubSizes(content: number, box: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(content);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(box);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
}

function renderBody(visualType: VisualType) {
  render(
    <VisualBodyBox visual={{ visualType }} className="visual__body" label="By sector">
      <table>
        <tbody>
          <tr>
            <td>Roads</td>
          </tr>
        </tbody>
      </table>
    </VisualBodyBox>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a visual body drawn at its box size', () => {
  test('that scrolls is a focusable region named by its visual', () => {
    stubSizes(400, 120);
    renderBody('TABLE');

    const region = screen.getByRole('region', { name: 'By sector' });
    expect(region.classList.contains('visual__body')).toBe(true);
    expect(region.tabIndex).toBe(0);
  });

  test('that fits is neither a region nor a tab stop', () => {
    stubSizes(120, 120);
    renderBody('TABLE');

    expect(screen.queryByRole('region')).toBeNull();
    expect(document.querySelector('.visual__body')?.hasAttribute('tabindex')).toBe(false);
  });
});

// 15 Dec 2026: a card made short showed a focus outline round its figure and cut the figure off.
describe('a visual body fitted to its box', () => {
  // jsdom has none; a real one reports each element as it starts to observe it, which is when the body is first measured.
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        readonly report: () => void;
        constructor(report: () => void) {
          this.report = report;
        }
        observe() {
          this.report();
        }
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  test('drawn smaller to fit is neither a region nor a tab stop', () => {
    stubSizes(200, 120);
    renderBody('CARD');

    expect(document.querySelector('.visual__body')?.classList.contains('is-scaled')).toBe(true);
    expect(screen.queryByRole('region')).toBeNull();
    expect(document.querySelector('.visual__fit')?.hasAttribute('tabindex')).toBe(false);
  });

  test('too large for the least readable scale scrolls as a focusable region named by its visual', () => {
    stubSizes(400, 120);
    renderBody('CARD');

    const region = screen.getByRole('region', { name: 'By sector' });
    expect(region.classList.contains('is-scrolling')).toBe(true);
    expect(region.tabIndex).toBe(0);
  });

  test('is measured at the exact width of its box, not the rounded one', () => {
    stubSizes(100, 100);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(102);
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      element.classList.contains('visual__fit')
        ? ({ width: '101.4px' } as CSSStyleDeclaration)
        : computed(element),
    );
    // The text takes a line more than fits when laid out narrower than 102px.
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return Number.parseFloat(this.style.inlineSize) < 102 ? 120 : 100;
    });
    renderBody('CARD');

    expect(document.querySelector('.visual__body')?.classList.contains('is-scaled')).toBe(true);
  });
});
