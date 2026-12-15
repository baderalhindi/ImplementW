import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { dashboardView, withDashboards } from '@/test/dashboardFixtures.ts';
import { sessionFor } from '@/test/identityAccessFixtures.ts';
import { type MockApi, mockApi } from '@/test/mockApi.ts';
import { designFieldsFixture } from '@/test/portfolioInsightFixtures.ts';
import { withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

import { type DesignView, type Visual, type VisualResult } from './designApi.ts';

// Several visuals selected and moved together (21 Nov 2026: "the user can select more than one visual, so he can drag them down or up at
// once, not visual by visual"). Ctrl, ⌘ or Shift on a visual's handle adds it to the selection; the arrow keys on any selected handle move
// them all. The pointer drag takes the same offset (shiftedTogether, visuals.test.ts).

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁨⁩]/g, '');

function card(title: string, [layoutColumn, layoutRow]: [number, number]): VisualResult {
  return {
    title: { ar: title, en: title },
    visualType: 'CARD',
    measures: ['PROJECTS'],
    groupBy: 'NONE',
    layoutColumn,
    layoutRow,
    layoutWidth: 4,
    layoutHeight: 2,
    groups: [
      {
        key: null,
        label: null,
        projects: 3,
        measured: 3,
        valueEntered: 3,
        values: [3],
        onPlan: null,
      },
    ],
    children: null,
  };
}

const DESIGN: DesignView = {
  isStandard: false,
  updatedAt: '2026-11-21T09:00:00Z',
  visuals: [card('First', [0, 0]), card('Second', [6, 0]), card('Third', [0, 4])],
};

/** The design with a container, "Box", under its cards: three cards side by side in it, with a free column after them. */
const WITH_CONTAINER: DesignView = {
  ...DESIGN,
  visuals: [
    ...DESIGN.visuals,
    {
      ...card('Box', [0, 8]),
      visualType: 'CONTAINER',
      measures: [],
      layoutWidth: 12,
      layoutHeight: 5,
      groups: [],
      children: [card('One', [0, 0]), card('Two', [4, 0]), card('Three', [0, 2])],
    },
  ],
};

const visualsSent = (body: unknown): Visual[] => (body as { visuals: Visual[] }).visuals;

function api(design: DesignView = DESIGN): MockApi {
  const mock = mockApi();
  withProjectLookups(mock);
  withDashboards(mock, { views: { PORTFOLIO: dashboardView('PORTFOLIO') } });
  return mock
    .on('GET', /^\/portfolio-insights\/design$/, { body: design })
    .on('GET', /^\/portfolio-insights\/design\/fields$/, { body: designFieldsFixture() })
    .on('POST', /^\/portfolio-insights\/design\/preview$/, (request) => ({
      body: {
        isStandard: false,
        updatedAt: null,
        visuals: visualsSent(request.body).map((visual) => ({
          ...visual,
          groups: DESIGN.visuals[0]?.groups ?? [],
          children:
            visual.children?.map((child) => ({
              ...child,
              groups: DESIGN.visuals[0]?.groups ?? [],
              children: null,
            })) ?? null,
        })),
      },
    }));
}

const rowsPreviewed = (mock: MockApi) =>
  Object.fromEntries(
    visualsSent(
      mock.requestsTo('POST', /^\/portfolio-insights\/design\/preview$/).at(-1)?.body ?? {
        visuals: [],
      },
    ).map((visual) => [visual.title.en, visual.layoutRow]),
  );

const moveHandle = (title: string) =>
  screen.getByRole('button', {
    name: (name) => plain(name) === plain(en('dashboards.designer.moveHandle', { title })),
  });

const isSelected = (title: string) =>
  screen.getByRole('region', { name: title }).classList.contains('is-selected');

async function openDesigner() {
  renderApp({ path: '/dashboards/design', session: sessionFor(['R02']) });
  await screen.findByRole('region', { name: 'Third' });
}

describe('several visuals selected together', () => {
  test('Ctrl on two handles selects both, and the Properties pane says two are selected', async () => {
    api();
    const user = userEvent.setup();
    await openDesigner();

    await user.keyboard('{Control>}');
    await user.click(moveHandle('First'));
    await user.click(moveHandle('Second'));
    await user.keyboard('{/Control}');

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      true,
      false,
    ]);
    expect(
      plain(screen.getByRole('region', { name: en('dashboards.designer.properties') }).textContent),
    ).toContain(plain(en('dashboards.designer.severalSelected', { count: 2 })));
  });

  test('the arrow keys on one selected handle move them all, and what they land on moves down below them', async () => {
    const mock = api();
    const user = userEvent.setup();
    await openDesigner();
    await user.keyboard('{Shift>}');
    await user.click(moveHandle('First'));
    await user.click(moveHandle('Second'));
    await user.keyboard('{/Shift}');

    act(() => {
      moveHandle('Second').focus();
    });
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

    // First and Second (two rows tall) go from row 0 to row 3, onto Third at row 4: Third moves to row 5, under them.
    await waitFor(() => {
      expect(rowsPreviewed(mock)).toEqual({ First: 3, Second: 3, Third: 5 });
    });
  });

  test('Ctrl on a selected handle takes it out, and a plain press selects one visual alone again', async () => {
    api();
    const user = userEvent.setup();
    await openDesigner();
    await user.keyboard('{Control>}');
    await user.click(moveHandle('First'));
    await user.click(moveHandle('Second'));
    await user.click(moveHandle('Third'));
    await user.click(moveHandle('Second'));
    await user.keyboard('{/Control}');

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      false,
      true,
    ]);

    await user.click(moveHandle('Second'));

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      false,
      true,
      false,
    ]);
  });
});

describe('box selection with the mouse', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** jsdom draws nothing: each visual is given a box on screen (x, y, width, height), the canvas from (0, 0). */
  function layOut(boxes: Record<string, [number, number, number, number]>) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const [x, y, width, height] = boxes[this.getAttribute('aria-label') ?? ''] ?? [0, 0, 0, 0];
      return {
        x,
        y,
        width,
        height,
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
        toJSON: () => ({}),
      };
    });
  }

  const canvasElement = () => {
    const element = document.querySelector<HTMLElement>('.designer__canvas');
    if (element === null) {
      throw new Error('The canvas is not there');
    }
    return element;
  };

  function drawBox(from: [number, number], to: [number, number], modifiers = {}) {
    fireEvent.pointerDown(canvasElement(), {
      button: 0,
      clientX: from[0],
      clientY: from[1],
      ...modifiers,
    });
    fireEvent.pointerMove(window, {
      clientX: (from[0] + to[0]) / 2,
      clientY: (from[1] + to[1]) / 2,
    });
    fireEvent.pointerMove(window, { clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(window, { clientX: to[0], clientY: to[1] });
  }

  test('a box dragged on empty canvas selects every visual it touches, and only those', async () => {
    api();
    await openDesigner();
    layOut({ First: [0, 0, 100, 50], Second: [200, 0, 100, 50], Third: [0, 200, 100, 50] });

    drawBox([150, 120], [90, 10]);

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      false,
      false,
    ]);

    drawBox([90, 10], [250, 40]);

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      true,
      false,
    ]);
  });

  test('with Shift the box adds to the selection; a press on empty canvas that does not move clears it', async () => {
    api();
    await openDesigner();
    layOut({ First: [0, 0, 100, 50], Second: [200, 0, 100, 50], Third: [0, 200, 100, 50] });

    drawBox([150, 120], [90, 10]);
    drawBox([150, 120], [50, 220], { shiftKey: true });

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      false,
      true,
    ]);

    fireEvent.pointerDown(canvasElement(), { button: 0, clientX: 400, clientY: 400 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 400 });

    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('visuals inside a container', () => {
  // 15 Dec 2026: the KPI condition cards could only be selected one at a time.
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const NAMES = ['First', 'Box', 'One', 'Two', 'Three'];
  const selectedNames = () => NAMES.filter(isSelected);
  const shiftPress = (title: string) => {
    fireEvent.pointerDown(screen.getByRole('region', { name: title }), {
      button: 0,
      shiftKey: true,
    });
  };
  const childrenSent = (mock: MockApi) =>
    Object.fromEntries(
      (
        visualsSent(
          mock.requestsTo('POST', /^\/portfolio-insights\/design\/preview$/).at(-1)?.body ?? {
            visuals: [],
          },
        ).find((visual) => visual.title.en === 'Box')?.children ?? []
      ).map((child) => [child.title.en, [child.layoutColumn, child.layoutRow]]),
    );
  const BOXES: Record<string, [number, number, number, number]> = {
    First: [0, 0, 100, 50],
    Second: [200, 0, 100, 50],
    Third: [0, 100, 100, 50],
    Box: [0, 200, 400, 200],
    One: [10, 240, 100, 50],
    Two: [130, 240, 100, 50],
    Three: [10, 310, 100, 50],
  };
  function layOut() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const [x, y, width, height] = BOXES[this.getAttribute('aria-label') ?? ''] ?? [0, 0, 0, 0];
      return new DOMRect(x, y, width, height);
    });
  }
  function drawBox(on: Element, from: [number, number], to: [number, number], modifiers = {}) {
    fireEvent.pointerDown(on, {
      button: 0,
      clientX: from[0],
      clientY: from[1],
      ...modifiers,
    });
    fireEvent.pointerMove(window, { clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(window, { clientX: to[0], clientY: to[1] });
  }
  const canvasElement = () => {
    const element = document.querySelector('.designer__canvas');
    if (element === null) {
      throw new Error('The canvas is not there');
    }
    return element;
  };

  test('Shift adds and takes out visuals of one container; one on the dashboard starts a new selection', async () => {
    api(WITH_CONTAINER);
    await openDesigner();

    fireEvent.pointerDown(screen.getByRole('region', { name: 'One' }), { button: 0 });
    shiftPress('Two');
    shiftPress('Three');
    expect(selectedNames()).toEqual(['One', 'Two', 'Three']);

    shiftPress('Two');
    expect(selectedNames()).toEqual(['One', 'Three']);

    shiftPress('First');
    expect(selectedNames()).toEqual(['First']);
  });

  test('the arrow keys move them together, kept within the container, and Delete removes them', async () => {
    const mock = api(WITH_CONTAINER);
    const user = userEvent.setup();
    await openDesigner();
    shiftPress('One');
    shiftPress('Two');

    act(() => {
      moveHandle('Two').focus();
    });
    // Twelve columns, the two take eight: four to the right at most.
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    await waitFor(() => {
      expect(childrenSent(mock)).toEqual({ One: [4, 0], Two: [8, 0], Three: [0, 2] });
    });

    await user.keyboard('{Delete}');
    await waitFor(() => {
      expect(childrenSent(mock)).toEqual({ Three: [0, 2] });
    });
    expect(screen.getByRole('region', { name: 'Box' })).toBeTruthy();
  });

  test('a box drawn from the container’s empty room selects the visuals in it that it touches', async () => {
    api(WITH_CONTAINER);
    await openDesigner();
    layOut();
    const box = screen.getByRole('region', { name: 'Box' });

    drawBox(box, [300, 300], [100, 250]);
    expect(selectedNames()).toEqual(['One', 'Two']);

    drawBox(box, [300, 380], [100, 340], { shiftKey: true });
    expect(selectedNames()).toEqual(['One', 'Two', 'Three']);

    // Pressed without a move, the container itself is selected, as before.
    drawBox(box, [300, 300], [300, 300]);
    expect(selectedNames()).toEqual(['Box']);
  });

  test('a box from the dashboard into one container selects inside it; round the whole container, or over other visuals too, it selects on the dashboard', async () => {
    api(WITH_CONTAINER);
    await openDesigner();
    layOut();

    drawBox(canvasElement(), [300, 420], [120, 280]);
    expect(selectedNames()).toEqual(['Two']);

    drawBox(canvasElement(), [420, 420], [-5, 190]);
    expect(selectedNames()).toEqual(['Box']);

    drawBox(canvasElement(), [300, 250], [50, 20]);
    expect(selectedNames()).toEqual(['First', 'Box']);
  });
});

describe('several visuals removed together', () => {
  // 24 Nov 2026, "I can't delete more than one selection in the dashboard".
  const titlesPreviewed = (mock: MockApi) => Object.keys(rowsPreviewed(mock)).sort();

  async function selectFirstAndThird(user: ReturnType<typeof userEvent.setup>) {
    await user.keyboard('{Control>}');
    await user.click(moveHandle('First'));
    await user.click(moveHandle('Third'));
    await user.keyboard('{/Control}');
  }

  test('the Properties pane removes all the visuals selected', async () => {
    const mock = api();
    const user = userEvent.setup();
    await openDesigner();
    await selectFirstAndThird(user);

    await user.click(
      screen.getByRole('button', {
        name: (name) =>
          plain(name) === plain(en('dashboards.designer.removeSelected', { count: 2 })),
      }),
    );

    expect(screen.queryByRole('region', { name: 'First' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Third' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Second' })).toBeTruthy();
    await waitFor(() => {
      expect(titlesPreviewed(mock)).toEqual(['Second']);
    });
  });

  test('Delete removes them all, wherever the focus is, but not while a box is being typed in', async () => {
    api();
    const user = userEvent.setup();
    await openDesigner();
    await selectFirstAndThird(user);

    // A box of the page being typed in keeps its own Delete.
    const search = document.createElement('input');
    document.body.append(search);
    act(() => {
      search.focus();
    });
    await user.keyboard('{Delete}');
    expect(screen.getByRole('region', { name: 'First' })).toBeTruthy();

    act(() => {
      search.blur();
      search.remove();
    });
    await user.keyboard('{Delete}');

    expect(screen.queryByRole('region', { name: 'First' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Third' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Second' })).toBeTruthy();
  });

  // 12 Dec 2026, "add a shortcut: Command D or Ctrl D duplicates".
  test('Ctrl+D or ⌘D duplicates them all, wherever the focus is, but not while a box is being typed in', async () => {
    api();
    const user = userEvent.setup();
    await openDesigner();
    await selectFirstAndThird(user);

    const search = document.createElement('input');
    document.body.append(search);
    act(() => {
      search.focus();
    });
    await user.keyboard('{Control>}d{/Control}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(1);

    act(() => {
      search.blur();
      search.remove();
    });
    await user.keyboard('{Control>}d{/Control}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(2);
    expect(screen.getAllByRole('region', { name: 'Third' })).toHaveLength(2);
    expect(screen.getAllByRole('region', { name: 'Second' })).toHaveLength(1);

    // The copies are now the ones selected: ⌘D copies them again.
    await user.keyboard('{Meta>}d{/Meta}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(3);
    expect(screen.getAllByRole('region', { name: 'Third' })).toHaveLength(3);
  });

  // 12 Dec 2026, "add Ctrl C and Ctrl V to copy and paste visuals".
  test('Ctrl+C copies them as they are; Ctrl+V or ⌘V pastes them, after they are removed too, and again each time', async () => {
    api();
    const user = userEvent.setup();
    await openDesigner();
    await selectFirstAndThird(user);

    await user.keyboard('{Control>}c{/Control}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(1);
    await user.keyboard('{Delete}');
    expect(screen.queryByRole('region', { name: 'First' })).toBeNull();

    await user.keyboard('{Control>}v{/Control}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(1);
    expect(screen.getAllByRole('region', { name: 'Third' })).toHaveLength(1);
    await user.keyboard('{Meta>}v{/Meta}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(2);
    expect(screen.getAllByRole('region', { name: 'Third' })).toHaveLength(2);

    // A box being typed in keeps its own paste.
    const search = document.createElement('input');
    document.body.append(search);
    act(() => {
      search.focus();
    });
    await user.keyboard('{Control>}v{/Control}');
    expect(screen.getAllByRole('region', { name: 'First' })).toHaveLength(2);
    act(() => {
      search.remove();
    });
  });
});

describe('a press on a visual’s body', () => {
  // 24 Nov 2026, "if I press a visual and press Shift to select another visual I can't do it".
  const body = (title: string) => {
    const element = screen.getByRole('region', { name: title }).querySelector('.visual__body');
    if (element === null) {
      throw new Error(`${title} has no body`);
    }
    return element;
  };

  test('selects it, and with Shift, Ctrl or ⌘ adds another visual to the selection', async () => {
    api();
    await openDesigner();

    fireEvent.pointerDown(body('First'), { button: 0 });
    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      false,
      false,
    ]);

    fireEvent.pointerDown(body('Second'), { button: 0, shiftKey: true });
    fireEvent.pointerDown(body('Third'), { button: 0, metaKey: true });
    expect([isSelected('First'), isSelected('Second'), isSelected('Third')]).toEqual([
      true,
      true,
      true,
    ]);

    fireEvent.pointerDown(body('Second'), { button: 0, ctrlKey: true });
    expect(isSelected('Second')).toBe(false);
  });
});
