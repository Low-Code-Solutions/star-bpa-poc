import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { App } from '@/App';

// BPA-146 (Ahsan, 4 Dec 2026, "fix the UI of the Projects page"): the Projects page (Projects and master data) in the portal's look. The action "Project assignments" is a tool pill (it was a bare text
// link), the Project picker is a toolbar row, and the five master data tabs and their table share one card with an underline on the selected tab and the table in the list-table look. Labels, roles and
// texts are unchanged (BPA-77). jsdom draws no layout, so the look is proved by the classes and by the stylesheet rules.
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const tab = (systemOfRecord: string, rows: Record<string, unknown>[]) => ({ systemOfRecord, rows });
const MASTER = {
  projectRef: 'PRJ-139',
  activities: tab('P6, read through the D365 PMS database', [
    { activityRef: 'A-2201', activityName: 'Synthetic activity', wbsRef: 'W-1', projectRef: 'PRJ-139', jobCodeRef: 'JC-1' },
  ]),
  costStructure: tab('D365 F&O Cost Control Report', []),
  drawings: tab('D365 F&O Document Control', []),
  reservedMaterials: tab('D365 F&O (PPC)', []),
  cuttingSheets: tab('FMS nesting', []),
};

function open(group: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const p = new URL(input.url).pathname;
      if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
      if (p === '/api/v1/me/projects') return json(200, [{ projectRef: 'PRJ-139' }, { projectRef: 'PRJ-142' }]);
      if (p === '/api/v1/projects/PRJ-139/master-data') return json(200, MASTER);
      return json(200, []);
    }),
  );
  window.history.pushState({}, '', '/projects');
  render(<App />);
}

describe('BPA-146 the Projects page look', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('BPA146_projectAssignmentsIsAToolPill', async () => {
    open('ppc-team');
    const pill = await screen.findByRole('link', { name: 'Project assignments' });
    expect(pill).toHaveClass('tool-pill');
    expect(pill).toHaveAttribute('href', '/projects/assignments');
    expect(pill.querySelector('svg')).not.toBeNull();
  });

  it('BPA146_otherGroupsHaveNoProjectAssignmentsPill', async () => {
    open('project-engineer');
    await screen.findByRole('heading', { level: 1, name: 'Projects' });
    expect(screen.queryByRole('link', { name: 'Project assignments' })).not.toBeInTheDocument();
  });

  it('BPA146_theProjectPickerIsAToolbarRow', async () => {
    open('ppc-team');
    const picker = await screen.findByLabelText('Project');
    expect(picker.closest('.list-tools')).not.toBeNull();
  });

  it('BPA146_theTabsAndTheirPanelShareOneCard', async () => {
    open('ppc-team');
    const tabs = await screen.findByRole('tablist', { name: 'Master data sections' });
    const card = tabs.closest('.detail-card') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card).toHaveClass('detail-card--tabs');
    expect(within(card).getByRole('tabpanel')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Activities',
      'Cost structure',
      'Drawings',
      'Reserved materials',
      'Cutting sheets',
    ]);
  });
});

describe('BPA-146 the Projects page stylesheet rules', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\r\n/g, '\n');
  const rule = (selector: string) => {
    const start = css.indexOf(`\n${selector} {`);
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
  };

  it('BPA146_theSelectedMasterDataTabIsUnderlinedInThePrimaryBlue', () => {
    expect(rule(".project-master-data .tabs [role='tab'][aria-selected='true']")).toContain(
      'border-bottom: 3px solid var(--primary)',
    );
  });

  it('BPA146_theMasterDataTablesUseTheListTableLook', () => {
    expect(rule('.project-master-data .sign-table')).toContain('width: 100%');
    expect(rule('.project-master-data .sign-table th')).toContain('background: var(--surface-subtle)');
  });
});
