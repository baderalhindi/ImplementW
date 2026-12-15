import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { translate } from '@/shared/i18n/i18n.ts';
import {
  APPROVER_ID,
  DELEGATOR_ID,
  inboxItem,
  RUN_ID,
  sessionAs,
  withApprovalNames,
} from '@/test/approvalFixtures.ts';
import { type MockReply, mockApi, page, problem } from '@/test/mockApi.ts';
import { accessibilityViolations, describeViolations, renderApp } from '@/test/renderApp.tsx';

// SCR-100 Approval Inbox: acceptance criteria 1 (only the approver's tasks) and 3 (empty state apart from loading),
// and the workbook's check that a delegate sees the delegated item.

const en = (key: string, params?: Record<string, string | number>) => translate('en', key, params);

function openInbox(
  inbox: MockReply | (() => MockReply | Promise<MockReply>),
  namesReadable = true,
) {
  const api = withApprovalNames(mockApi(), { namesReadable }).on(
    'GET',
    /^\/approval-tasks$/,
    inbox,
  );
  renderApp({ path: '/approvals/inbox', session: sessionAs(APPROVER_ID) });
  return api;
}

function present<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('The row is not there');
  }
  return value;
}

describe('SCR-100 Approval Inbox', () => {
  test('shows a loading state, then a distinct "no pending approvals" empty state', async () => {
    let answer: (reply: MockReply) => void = () => undefined;
    openInbox(
      () =>
        new Promise<MockReply>((resolve) => {
          answer = resolve;
        }),
    );

    const loading = await screen.findByText(en('approvals.inbox.loading'));
    expect(loading.getAttribute('role')).toBe('status');
    expect(screen.queryByText(en('approvals.inbox.empty'))).toBeNull();

    answer({ body: page([]) });

    const empty = await screen.findByText(en('approvals.inbox.empty'));
    expect(empty.textContent).toBe('No pending approvals');
    expect(screen.queryByText(en('approvals.inbox.loading'))).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });

  test('names the project each row decides, by its Formal Project ID and title (stage QA D1-01)', async () => {
    openInbox({
      body: page([
        inboxItem({
          instance: {
            ...inboxItem().instance,
            routingKey: 'PROJECT_REGISTRATION',
            subject: { module: 'Project', type: 'Project', id: 'p1', revisionNo: 1 },
          },
          project: {
            id: 'p1',
            formalProjectId: 'PRJ-000123',
            title: { text: 'طريق الساحل', language: 'AR' },
          },
        }),
        inboxItem({ taskId: '17171717-0000-4000-8000-000000000b02', project: null }),
      ]),
    });

    const table = await screen.findByRole('table', { name: en('approvals.inbox.caption') });
    const [, named, unnamed] = within(table).getAllByRole('row');
    expect(within(present(named)).getByText('PRJ-000123')).toBeTruthy();
    expect(within(present(named)).getByText('طريق الساحل').getAttribute('lang')).toBe('ar');
    // The row's checkbox names the project as well.
    expect(
      within(present(named)).getByRole('checkbox').getAttribute('aria-label')?.replace(/[⁨⁩]/g, ''),
    ).toContain(`${en('approvals.routing.PROJECT_REGISTRATION')} PRJ-000123 طريق الساحل`);
    expect(present(unnamed).querySelector('.subject__project')).toBeNull();
  });

  test('lists exactly the tasks the API returns for the caller, read from the inbox endpoint only', async () => {
    const api = openInbox({
      body: page([
        inboxItem(),
        inboxItem({ taskId: '17171717-0000-4000-8000-000000000b02', sequenceNo: 2 }),
      ]),
    });

    const table = await screen.findByRole('table', { name: en('approvals.inbox.caption') });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getAllByText('Change request')).toHaveLength(2);
    expect(await within(table).findAllByText('Faisal Requester')).toHaveLength(2);
    expect(await within(table).findAllByText('Portfolio Manager (R02)')).toHaveLength(2);

    // The scope is the server's (TASK-035 D-4): the screen asks one question and adds nothing of its own.
    const [request] = api.requestsTo('GET', /^\/approval-tasks$/);
    expect(request?.query.get('page')).toBe('1');
    expect(request?.query.get('pageSize')).toBe('25');
    expect(api.requestsTo('GET', /^\/approval-instances/)).toHaveLength(0);
    expect(
      within(table)
        .getAllByRole('link', { name: en('approvals.viewHistory') })[0]
        ?.getAttribute('href'),
    ).toBe(`/approvals/instances/${RUN_ID}`);
    expect(describeViolations(await accessibilityViolations())).toBe('');
  });

  test('a task decided under a delegation is listed with the delegator it is decided for', async () => {
    openInbox({ body: page([inboxItem({ onBehalfOfUserId: DELEGATOR_ID })]) });

    const table = await screen.findByRole('table');
    expect(
      await within(table).findByText(en('approvals.inbox.onBehalfOf', { name: 'Huda Delegator' })),
    ).toBeTruthy();
  });

  test("a task of the approver's own carries no authority badge", async () => {
    openInbox({ body: page([inboxItem()]) });

    const table = await screen.findByRole('table');
    expect(within(table).queryByText(/On behalf of/)).toBeNull();
  });

  test('without USER_VIEW and ROLE_VIEW, people and roles are shown by a shortened id', async () => {
    openInbox({ body: page([inboxItem({ onBehalfOfUserId: DELEGATOR_ID })]) }, false);

    const table = await screen.findByRole('table');
    expect(
      within(table).getByText(en('common.people.unknownUser', { id: 'b2b2b2b2' })),
    ).toBeTruthy();
    expect(
      within(table).getByText(en('approvals.people.unknownRole', { id: 'd4d4d4d4' })),
    ).toBeTruthy();
    expect(
      within(table).getByText(
        en('approvals.inbox.onBehalfOf', {
          name: en('common.people.unknownUser', { id: 'c3c3c3c3' }),
        }),
      ),
    ).toBeTruthy();
  });

  test('the decisions read from expected to final: Approve, Return, Reject', async () => {
    openInbox({ body: page([inboxItem()]) });

    const table = await screen.findByRole('table');
    const [, row] = within(table).getAllByRole('row');
    const buttons = within(present(row)).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Approve', 'Return', 'Reject']);
    expect(buttons[0]?.className).toContain('button--primary');
    expect(buttons[2]?.className).toContain('button--danger');
  });

  test('a task due within a day is marked due soon, with how long is left', async () => {
    openInbox({
      body: page([inboxItem({ dueAt: new Date(Date.now() + 3 * 3_600_000).toISOString() })]),
    });

    const table = await screen.findByRole('table');
    expect(within(table).getByText(en('approvals.dueSoon'))).toBeTruthy();
    expect(within(table).getByText('in 3 hours')).toBeTruthy();
    expect(within(table).queryByText(en('approvals.overdue'))).toBeNull();
  });

  test('an overdue task is marked overdue', async () => {
    openInbox({ body: page([inboxItem({ dueAt: '2026-01-01T00:00:00Z' })]) });

    const table = await screen.findByRole('table');
    expect(within(table).getByText(en('approvals.overdue'))).toBeTruthy();
  });

  test('without approval authority the refusal is shown as an error, not as an empty inbox', async () => {
    openInbox(problem(403, 'PERMISSION_DENIED'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(en('approvals.problems.permissionDenied'));
    expect(screen.queryByText(en('approvals.inbox.empty'))).toBeNull();
  });

  test('a failed read can be retried', async () => {
    let attempts = 0;
    openInbox(() => {
      attempts += 1;
      return attempts === 1 ? problem(503, 'UNAVAILABLE') : { body: page([inboxItem()]) };
    });

    const alert = await screen.findByRole('alert');
    within(alert)
      .getByRole('button', { name: en('common.actions.retry') })
      .click();

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeTruthy();
    });
  });
});
