import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from '@/App';
import { actionsOf, canOpenModule, canOpenSubPage, menuFor, type ModuleKey } from '@/features/navigation/navigation';

// BPA-148 (Ahsan, 14 Dec 2026): persona x left-bar item and persona x parent-page action, as docs/ui-prototype/03-Personas-all.html draws them (`NAVR`, `TOOLS`, `PARENT` and each persona's `mods`). The tables are
// written out here on purpose (not read from navigation.ts), so the test fails when the rule and the prototype differ. ASSUMPTION: the prototype is the rule (the U-D87 table is not in the repo, Q19).
// Leadership is not in the tables: its cells are fixed at the end and must not change.
const BAR: Record<string, ModuleKey[]> = {
  'time-method-analyst': ['wps', 'mh', 'projects'],
  'workpack-owner': ['wps', 'mh', 'projects'],
  'project-engineer': ['wps', 'projects'],
  'production-planner': ['wps', 'mp', 'mh', 'projects'],
  'project-manager': ['wps', 'mp', 'mh', 'projects'],
  'production-team': ['wps', 'sheets', 'mp', 'projects'],
  supervisor: ['sheets', 'mp', 'mh', 'projects'],
  timekeeper: ['sheets', 'mp', 'mh', 'projects'],
  'production-supervisor': ['sheets', 'mp', 'mh', 'projects'],
  'ppc-team': ['wps', 'sheets', 'mp', 'mh', 'projects'],
  'cost-controller': ['mh', 'projects'],
};
const LABEL: Record<ModuleKey, string> = {
  wps: 'Work Packs',
  sheets: 'Time sheets',
  mp: 'Manpower',
  mh: 'Man-hours',
  projects: 'Projects',
};
const ALL: ModuleKey[] = ['wps', 'sheets', 'mp', 'mh', 'projects'];

/** The labels of the actions of each parent page, by persona (a parent not listed has none). */
const ACTIONS: Record<string, Partial<Record<ModuleKey, string[]>>> = {
  'time-method-analyst': { wps: ['Create Work Pack', 'Print Work Packs'] },
  'production-planner': { wps: ['Schedule'] },
  'production-team': { wps: ['Worker assignments'] },
  supervisor: { sheets: ['Upload hours'] },
  'ppc-team': { mh: ['Hour Journal', 'FMS files'], projects: ['Project assignments'] },
  'project-manager': { mh: ['CBS cost alerts'], projects: ['Weekly progress'] },
  'cost-controller': { mh: ['By CBS'] },
};

describe('BPA-148 persona x left-bar item', () => {
  const cells = Object.keys(BAR).flatMap((group) => ALL.map((m) => [group, m] as const));
  it.each(cells)('BPA148_%s_hasBarItem_%s', (group, module) => {
    const shown = menuFor([group]).some((item) => item.label === LABEL[module]);
    expect(shown).toBe(BAR[group].includes(module));
    expect(canOpenModule([group], module)).toBe(BAR[group].includes(module));
  });

  it.each(Object.keys(BAR))('BPA148_theBarOf_%s_isInTheFixedOrder', (group) => {
    const labels = menuFor([group])
      .map((i) => i.label)
      .filter((l) => Object.values(LABEL).includes(l));
    expect(labels).toEqual(ALL.filter((m) => BAR[group].includes(m)).map((m) => LABEL[m]));
  });
});

describe('BPA-148 persona x parent-page action', () => {
  const cells = Object.keys(BAR).flatMap((group) => ALL.map((m) => [group, m] as const));
  it.each(cells)('BPA148_%s_actionsOn_%s', (group, parent) => {
    expect(actionsOf([group], parent).map((a) => a.label)).toEqual(ACTIONS[group]?.[parent] ?? []);
  });

  it('BPA148_everyActionIsOnAParentThePersonaHas', () => {
    for (const group of Object.keys(BAR)) {
      for (const parent of ALL) {
        if (actionsOf([group], parent).length > 0) expect(BAR[group]).toContain(parent);
      }
    }
  });

  it('BPA148_anActionWithAPageIsGuardedForTheOthers', () => {
    expect(canOpenSubPage(['time-method-analyst'], 'create')).toBe(true);
    expect(canOpenSubPage(['production-planner'], 'create')).toBe(false);
    expect(canOpenSubPage(['production-planner'], 'schedule')).toBe(true);
    expect(canOpenSubPage(['ppc-team'], 'schedule')).toBe(false);
    expect(canOpenSubPage(['ppc-team'], 'assignments')).toBe(true);
    expect(canOpenSubPage(['project-manager'], 'assignments')).toBe(false);
  });
});

// Leadership guard: its cells are as they are on main (BPA-118 owns them). A failure means a change touched Leadership: undo the change, do not edit this test.
describe('BPA-148 leadership is unchanged', () => {
  it('BPA148_leadershipBarAndActionsAreUnchanged', () => {
    expect(menuFor(['leadership']).map((i) => i.label)).toEqual([
      'Dashboard',
      'Tasks pending',
      'Work Packs',
      'Time sheets',
      'Manpower',
      'Man-hours',
      'Projects',
    ]);
    for (const parent of ALL) expect(actionsOf(['leadership'], parent)).toEqual([]);
    expect(canOpenSubPage(['leadership'], 'project')).toBe(true);
    for (const page of ['create', 'print', 'schedule', 'assignments']) expect(canOpenSubPage(['leadership'], page)).toBe(false);
  });
});

describe('BPA-148 a hidden sub-page opened by URL shows the not-allowed state', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it.each([
    ['production-planner', '/workpacks/new'],
    ['ppc-team', '/workpacks/schedule'],
    ['production-team', '/workpacks/print'],
    ['project-manager', '/projects/assignments'],
  ])('BPA148_%s_opening_%s_isRefused', async (group, path) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: Request) => {
        const p = new URL(input.url).pathname;
        if (p === '/api/v1/me') return json(200, { username: group, groups: [group] });
        if (p === '/api/v1/business-date') return json(200, { date: '2026-11-19', zone: 'Asia/Riyadh' });
        return json(200, []);
      }),
    );
    window.history.pushState({}, '', path);
    render(<App />);
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
  });
});
