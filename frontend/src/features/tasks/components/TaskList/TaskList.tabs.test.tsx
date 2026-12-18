import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { createQueryClient } from '@/App';
import { apiClient } from '@/services/apiClient';
import { TaskList } from './TaskList';

// BPA-148 (Ahsan, 18 Dec 2026): the PPC Team's My tasks has an Approvals tab (the hours approval at the end of the chain) and an FMS tab (what PPC does with FMS).
const TASKS = [
  {
    key: '1',
    name: 'Approve hours',
    elementId: 'UserTask_ApproveHoursPpc',
    processInstanceKey: '10',
    creationDate: '2026-12-17T07:00:00Z',
    workpackNumber: 'WP-000457',
  },
  {
    key: '2',
    name: 'Send hours to FMS',
    elementId: 'UserTask_SendHoursToFms',
    processInstanceKey: '11',
    creationDate: '2026-12-17T07:00:00Z',
    weekEnding: '2026-12-10',
  },
  {
    key: '3',
    name: 'Upload completion report',
    elementId: 'UserTask_UploadCompletionReport',
    processInstanceKey: '12',
    creationDate: '2026-12-17T07:00:00Z',
    weekEnding: '2026-12-10',
  },
];

function show(groups: string[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const body = new URL(input.url).pathname === '/api/v1/tasks' ? TASKS : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <TaskList api={apiClient()} groups={groups} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('My tasks tabs of the PPC Team', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('BPA148_thePpcTeamSeesTheHoursApprovalOnTheApprovalsTabAndTheFmsWorkOnTheFmsTab', async () => {
    show(['ppc-team']);
    const approvals = await screen.findByRole('tab', { name: /Approvals/ });
    expect(approvals).toHaveAttribute('aria-selected', 'true');
    expect(approvals).toHaveTextContent('1');
    expect(screen.getByRole('tab', { name: /FMS/ })).toHaveTextContent('2');
    const table = screen.getByRole('table', { name: 'My tasks' });
    expect(await within(table).findByText('Approve hours')).toBeInTheDocument();
    expect(within(table).queryByText('Send hours to FMS')).toBeNull();

    await userEvent.click(screen.getByRole('tab', { name: /FMS/ }));

    expect(within(table).getByText('Send hours to FMS')).toBeInTheDocument();
    expect(within(table).getByText('Upload completion report')).toBeInTheDocument();
    expect(within(table).queryByText('Approve hours')).toBeNull();
  });

  it('BPA148_otherPersonasSeeOneListWithoutTabs', async () => {
    show(['supervisor']);
    await waitFor(() => expect(screen.getByText('Approve hours')).toBeInTheDocument());
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByText('Send hours to FMS')).toBeInTheDocument();
  });
});
