import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import { mockApi, page } from '@/test/mockApi.ts';
import { reviewerSession, withProjectLookups } from '@/test/projectFixtures.ts';
import { renderApp } from '@/test/renderApp.tsx';

// 4 Dec 2026: the project import has an Arabic and an English template, each filled in its own language.

const en = (key: string) => translate('en', key);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('The project import templates', () => {
  test('the English template is asked for in English and saved under its own name', async () => {
    const api = withProjectLookups(mockApi())
      .on('GET', /^\/project-import-batches$/, { body: page([]) })
      .on('GET', /^\/project-import-value-requests$/, { body: page([]) })
      .on('GET', /^\/project-import-batches\/import-template\/content$/, {
        body: new Blob(['PK']),
      });
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn(() => 'blob:template'),
        revokeObjectURL: vi.fn(),
      }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderApp({ path: '/projects/import', session: reviewerSession() });
    const user = userEvent.setup();

    expect(
      await screen.findByRole('button', { name: en('projects.import.downloadArabic') }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: en('projects.import.downloadEnglish') }));

    await waitFor(() => {
      expect(click).toHaveBeenCalledTimes(1);
    });
    const [request] = api.requestsTo('GET', /import-template\/content$/);
    expect(request?.query.get('language')).toBe('en');
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'project-import-template-en.xlsx',
    );
  });
});
