#!/usr/bin/env node
// BPA-148 (plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-148.md): generates the prototype's 120-project dataset as Flyway SQL.
//
//   node scripts/gen-prototype-dataset.mjs          writes backend/src/main/resources/db/demo-prototype/R__demo_prototype_*.sql
//   node scripts/gen-prototype-dataset.mjs --check  exits 1 when the committed files differ from what this script writes now
//
// The data is the prototype's own: build() below is a port of build() in docs/ui-prototype/02-Leadership-dashboard.html (same LCG seed 20261125, same draw order, so the same
// 120 projects, Work Packs, Workers and weekly lines). What the prototype does not have, because it keeps one figure per Work Pack and week, is derived here and is an ASSUMPTION:
// the day-level hour lines (see dayLines), the activity plan per week, the CBS forecast and the drawings. Synthetic data only; every row is created_by 'seed-demo120'.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT_DIR = path.join(HERE, '..', 'backend', 'src', 'main', 'resources', 'db', 'demo-prototype');

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// 1. The prototype's build(), ported line by line. Do not change the order of the R() calls: the dataset is the sequence.
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
export function build() {
  let s = 20261125;
  const R = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = (a) => a[Math.floor(R() * a.length)];
  const between = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pad = (n, k) => String(n).padStart(k, '0');
  const DISC = [['Structural', ['Cutting', 'Welding', 'Finishing'], '2310'], ['Piping', ['Cutting', 'Welding', 'Finishing'], '2320'], ['E&I', ['E&I'], '2330'], ['Painting', ['Finishing'], '2340']];
  const TYPES = [['Deck module', 'Fixed Facilities (Deck)', 'Fabrication & Erection'], ['Jacket', 'Fixed Facilities (Jacket)', 'Fabrication & Erection'], ['Subsea skid', 'Subsea', 'Fabrication Engineering'],
    ['Subsea manifold', 'Subsea', 'Fabrication Engineering'], ['Brownfield tie-in', 'Brownfield', 'Fabrication Engineering'], ['Topside module', 'Fixed Facilities (Deck)', 'Fabrication & Erection']];
  const STAGE20 = ['In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress', 'In Progress',
    'Quotation', 'Confirmed', 'Confirmed', 'Budgeted', 'Budgeted', 'Final Billing', 'Closed', 'Closed'];
  const projects = [];
  for (let i = 0; i < 120; i++) {
    const t = TYPES[(i * 7) % 6], st0 = STAGE20[(i * 13) % 20], yr = st0 === 'Closed' || st0 === 'Final Billing' ? '2025' : '2026', lead = R() < 0.6 ? 0 : R() < 0.6 ? 1 : 2;
    projects.push({ idx: i, code: 'FC-' + yr + '-' + pad(i + 1, 3), short: t[0] + ' ' + pad(i + 1, 3), stage: st0, ftype: t[1], yard: t[2], crpo: st0 === 'Quotation' ? '' : 'CRPO-' + (4300 + i), lead, live: st0 === 'In Progress' });
  }
  projects.forEach((p) => { p.name = p.code + ' ' + p.short; });
  const facilities = [], activities = [], wps = [], workers = [], supervisors = [], lines = [], events = [];
  const POSW = [['Fitter', 26], ['Welder', 22], ['Pipe Fitter', 14], ['Grinder', 12], ['Blaster', 7], ['Painter', 10], ['Electrician', 9]];
  const posPick = () => { const x = R() * 100; let a = 0; for (let k = 0; k < POSW.length; k++) { a += POSW[k][1]; if (x < a) return POSW[k][0]; } return 'Fitter'; };
  let wpNo = 1000, badge = 10000;
  projects.filter((p) => p.live).forEach((p) => {
    ['Main structure', 'Secondary structure'].forEach((fn, fi) => { facilities.push({ proj: p.code, code: p.code + '-F' + (fi + 1), name: fn }); });
    for (let y = 0; y < 2; y++) {
      const ys = { id: supervisors.length, name: 'Yard Supervisor ' + pad(supervisors.length + 1, 3), proj: p.code, crew: [] };
      supervisors.push(ys);
      const n = between(20, 30);
      for (let k = 0; k < n; k++) {
        const w = { idx: workers.length, badge: 'E' + (badge++), name: 'Worker ' + pad(workers.length + 1, 4), pos: posPick(), et: R() < 0.26 ? 'Rental' : 'Direct Hire', dept: 'Production', ys: ys.id, proj: p.code, leaveNext: R() < 0.05 };
        workers.push(w); ys.crew.push(w.idx);
      }
    }
    DISC.forEach((d, di) => {
      const act = { proj: p.code, pIdx: p.idx, id: 'A-' + (10000 + p.idx * 100 + di * 10), name: d[0], disc: d[0], fac: p.code + '-F' + (di % 2 + 1), wbs: p.code.slice(3) + '.' + (di % 2 + 1) + '.' + (di + 1), cbs: d[2] };
      activities.push(act);
      const nW = between(4, 7);
      for (let j = 0; j < nW; j++) {
        const r = R(), status = r < 0.22 ? 'Completed' : r < 0.62 ? 'In Progress' : r < 0.78 ? 'Released' : 'Draft';
        const est = {}; d[1].forEach((ph) => { est[ph] = between(8, 30) * 40; });
        const estT = Object.keys(est).reduce((a, k2) => a + est[k2], 0);
        const dur = between(4, 8), stw = status === 'Completed' ? between(33, 46 - dur + 1) : status === 'In Progress' ? between(Math.max(40, 49 - dur), 47) : status === 'Released' ? between(49, 50) : null;
        const pace = status === 'Completed' ? 1 : 1 - 0.09 * p.lead - R() * 0.06, pf = 0.92 + R() * 0.32, ready = status !== 'Draft';
        const wp = {
          no: 'WP-00' + (wpNo++), proj: p.code, pIdx: p.idx, act: act.id, actName: act.name, disc: d[0], cbs: d[2], fac: act.fac, status, est, estT, phases: d[1], start: stw, dur, pace, pf,
          mat: ready || R() < 0.62, dwg: ready || R() < 0.6 ? 'IFC' : 'IFA', rev: (status === 'Draft' && R() < 0.22) || (status === 'In Progress' && R() < 0.06),
          scheduled: status !== 'Draft' && (status !== 'Released' || R() < 0.55), ys: supervisors[supervisors.length - 1 - (j % 2)].id, crew: [], retraction: status === 'In Progress' && R() < 0.05,
          fmsNotRead: status === 'In Progress' && R() < 0.05, traceNo: '', due: stw ? stw + dur - 1 : between(50, 54), released: stw ? stw - 1 : null,
        };
        wp.traceNo = wp.mat ? 'TR-' + between(10000, 99999) : '';
        wp.assigned = wp.scheduled && (status !== 'Released' || R() < 0.5);
        if (wp.assigned) { const cr = supervisors[wp.ys].crew, c0 = between(0, cr.length - 6), cn = between(5, Math.min(12, cr.length - c0)); wp.crew = cr.slice(c0, c0 + cn); }
        wps.push(wp);
      }
    });
  });
  const REASONS = { Timekeeper: 'Hours above daily limit', 'Production Supervisor': 'Wrong phase booked', 'PPC Team': 'Worker on approved leave' };
  const linesByWp = {};
  wps.forEach((w) => {
    w.earnedPct = {}; w.planPct = {}; linesByWp[w.no] = [];
    for (let wk = 30; wk <= 56; wk++) {
      w.planPct[wk] = w.start == null ? 0 : Math.max(0, Math.min(100, Math.round((wk - (w.start - projects[w.pIdx].lead) + 1) / w.dur * 100)));
      w.earnedPct[wk] = w.start == null || wk > 46 ? null : Math.max(0, Math.min(100, Math.round((wk - w.start + 1) / w.dur * 100 * w.pace)));
    }
    if (w.status === 'Completed') for (let c = w.start + w.dur - 1; c <= 46; c++) w.earnedPct[c] = 100;
    if (w.status !== 'In Progress' && w.status !== 'Completed') return;
    const end = w.status === 'Completed' ? Math.min(46, w.start + w.dur - 1) : 48;
    let prev = 0;
    for (let wk2 = w.start; wk2 <= end; wk2++) {
      const e = wk2 <= 46 ? w.earnedPct[wk2] : Math.min(100, Math.round((wk2 - w.start + 1) / w.dur * 100 * w.pace));
      const inc = Math.max(e - prev, 3); prev = e;
      const phase = w.phases[Math.min(w.phases.length - 1, Math.floor(Math.max(0, e - 1) / 100 * w.phases.length))];
      const h = Math.round(w.estT * inc / 100 * w.pf * (wk2 === 48 ? 0.55 : 1));
      let status = 'Approved', wait = 0, ret = null;
      if (wk2 === 47) { const r2 = R(); status = r2 < 0.55 ? 'Approved' : r2 < 0.67 ? 'With PPC Team' : r2 < 0.82 ? 'With Production Supervisor' : r2 < 0.9 ? 'With Timekeeper' : 'Returned'; }
      if (wk2 === 48) { const r3 = R(); status = r3 < 0.45 ? 'Draft' : r3 < 0.7 ? 'With Timekeeper' : r3 < 0.85 ? 'With Production Supervisor' : r3 < 0.92 ? 'With PPC Team' : 'Returned'; }
      if (status !== 'Approved' && status !== 'Draft') wait = status === 'Returned' ? between(1, 6) * 24 : between(4, 96);
      if (status === 'Returned') { const by = pick(['Timekeeper', 'Production Supervisor', 'PPC Team']); ret = { by, reason: REASONS[by], times: R() < 0.3 ? 2 : 1 }; }
      const ln = { id: 'TS-' + pad(lines.length + 1, 6), wp: w, week: wk2, phase, h, st: status, wait, ret, crewN: Math.max(1, w.crew.length) };
      lines.push(ln); linesByWp[w.no].push(ln);
    }
  });
  const wpsByProj = {}, health = {};
  projects.forEach((p) => { wpsByProj[p.code] = []; });
  wps.forEach((w) => { wpsByProj[w.proj].push(w); });
  projects.forEach((p) => {
    const ws = wpsByProj[p.code];
    if (!ws.length) { health[p.code] = 'No plan data'; return; }
    let e = 0, pl = 0;
    ws.forEach((w) => { e += w.estT * (w.earnedPct[46] || 0) / 100; pl += w.estT * (w.planPct[46] || 0) / 100; });
    health[p.code] = e < pl * 0.97 ? 'Behind plan' : 'On plan';
  });
  return { projects, facilities, activities, wps, workers, supervisors, lines, linesByWp, wpsByProj, health, events, DISC };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// 2. Derived facts (ASSUMPTION: the prototype keeps one hours figure per Work Pack and week; the database keeps one line per Worker, day and phase)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const DAY = 86400000;
export const weekEnd = (w) => new Date(Date.UTC(2026, 10, 19) + (w - 47) * 7 * DAY); // Thursday of week w (week 47 ends Thursday 19 Nov 2026)
export const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(d.getTime() + n * DAY);
const DAILY_CAP = 14; // hours a Worker is given per day, over all Work Packs; the live rule (app.daily-hours-limit) is 16, which leaves room for what a user books on top
const PHASE_ROOM = 0.95; // a seeded phase is never booked above 95 % of its budget, so a Supervisor can book more (Decision_HoursWithinBudget)
const DB_PHASE = { 'E&I': 'Engineering' }; // D3: the prototype's E&I phase is not in the workpack_phase CHECK; it maps to Engineering (ASSUMPTION)
export const dbPhase = (p) => DB_PHASE[p] || p;

/**
 * Day-level hour lines. A prototype line is (Work Pack, week, phase, hours h, status). Here h is spread over the days of the week that have passed (Sunday to Thursday; week 48 only
 * Sunday and Monday, the two days before the demo clock 23 Nov), and over Workers of the Work Pack's yard, each at most DAILY_CAP hours a day over all Work Packs. The Work Pack's crew
 * is the prototype's; when it cannot carry the hours, yard-mates are added to the assignment. Hours that no Worker has room for are dropped, and so are hours above the phase budget.
 * Returns { groups: [{wp, worker, week, phase, hpd, days}], assigned: Map(wp.no -> Set(worker idx)), effective: Map(line.id -> hours), dropped }.
 */
export function dayLines(D) {
  const used = new Map(); // key worker:week -> hours per day already given
  const phaseUsed = new Map(); // key wp:phase -> hours
  const assigned = new Map();
  const groups = [], effective = new Map();
  let wanted = 0, kept = 0;
  for (const w of D.wps) assigned.set(w.no, new Set(w.crew));
  const ordered = [...D.lines].sort((a, b) => a.week - b.week || (a.wp.no < b.wp.no ? -1 : 1));
  for (const ln of ordered) {
    const w = ln.wp, days = ln.week === 48 ? 2 : 5;
    wanted += ln.h;
    const room = Math.floor(w.est[ln.phase] * PHASE_ROOM - (phaseUsed.get(w.no + ':' + ln.phase) || 0));
    let need = Math.min(ln.h, Math.max(0, room)) / days; // hours per day over all Workers
    const yard = D.supervisors[w.ys].crew;
    const candidates = [...w.crew, ...yard.filter((i) => !w.crew.includes(i))];
    let given = 0;
    for (const i of candidates) {
      if (need <= 0) break;
      const wk = D.workers[i];
      if (ln.week === 48 && wk.leaveNext) continue; // on approved leave 22 to 24 Nov: no hours on 22 and 23 Nov
      const key = i + ':' + ln.week, left = DAILY_CAP - (used.get(key) || 0);
      if (left <= 0) continue;
      const hpd = Math.min(left, 8, Math.ceil(need));
      used.set(key, (used.get(key) || 0) + hpd);
      need -= hpd; given += hpd;
      assigned.get(w.no).add(i);
      groups.push({ wp: w, worker: i, week: ln.week, phase: ln.phase, hpd, days });
    }
    effective.set(ln.id, given * days);
    kept += given * days;
    phaseUsed.set(w.no + ':' + ln.phase, (phaseUsed.get(w.no + ':' + ln.phase) || 0) + given * days);
  }
  return { groups, assigned, effective, wanted, kept };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// 3. SQL. Every statement is idempotent (ON CONFLICT DO NOTHING or WHERE NOT EXISTS); nothing is deleted or updated; foreign keys are resolved by natural key.
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const BY = 'seed-demo120';
const REF47 = Date.UTC(2026, 10, 19, 6, 0, 0); // the demo clock of the prototype's week: Thursday 19 Nov 2026 06:00 UTC
const REF48 = Date.UTC(2026, 10, 23, 6, 0, 0); // Monday 23 Nov 2026 06:00 UTC: the demo clock of the stack (BPA_CLOCK_TODAY=2026-11-23)
const HOUR = 3600000;
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const qn = (s) => (s == null || s === '' ? 'NULL' : q(s));
const ts = (ms) => "TIMESTAMPTZ '" + new Date(ms).toISOString().replace('T', ' ').replace(/\.\d+Z$/, '+00') + "'";
const num = (n) => String(Math.round(n * 100) / 100);
const wpNum = (w) => 800000 + w.seq;
const wpRef = (w) => 'WP-' + wpNum(w);
const MATERIALS = ['MAT-PIPE-06', 'MAT-FLG-02', 'MAT-PLATE-12', 'MAT-PIPE-08'];
const DEPT = { Structural: 'Fabrication', Piping: 'Fabrication', 'E&I': 'Assembly', Painting: 'Painting' };
const PHASE_CODE = { Engineering: 0, Cutting: 1, Welding: 2, Finishing: 3 };
const STATUS_CODE = { Draft: 0, Submitted: 1, Approved: 2, Returned: 3 };
const STEP = { Timekeeper: 'Timekeeper', 'Production Supervisor': 'ProductionSupervisor', 'PPC Team': 'Ppc' };
const STEP_USER = { Timekeeper: 'timekeeper', ProductionSupervisor: 'production-supervisor', Ppc: 'ppc-team' };

/** INSERT ... VALUES in chunks, so no statement is huge. */
function insertValues(head, tuples, tail, chunk = 1000) {
  const out = [];
  for (let i = 0; i < tuples.length; i += chunk) out.push(head + '\nVALUES ' + tuples.slice(i, i + chunk).join(',\n       ') + '\n' + tail + ';');
  return out.join('\n');
}
/** INSERT ... SELECT ... FROM (VALUES ...) v(cols); selectBody holds {values} where the derived table goes. */
function insertFromValues(insertHead, selectBody, cols, tuples, tail, chunk = 1500) {
  const out = [];
  for (let i = 0; i < tuples.length; i += chunk) {
    const v = '(VALUES ' + tuples.slice(i, i + chunk).join(', ') + ') AS v(' + cols + ')';
    out.push(insertHead + '\n' + selectBody.replace('{values}', v) + (tail ? '\n' + tail : '') + ';');
  }
  return out.join('\n');
}
const header = (n, title, extra) => `-- R__seed_reference_data_demo_prototype_${n}.sql (BPA-148; plan intent/BPA-117-leadership-manpower-dashboard/plans/BPA-148.md)
-- GENERATED by scripts/gen-prototype-dataset.mjs: do not edit by hand; run \`node scripts/gen-prototype-dataset.mjs\` and commit the result (\`--check\` fails when they differ).
-- DEMO DATA, ${title}. Loaded ONLY by the profiles local and showcase (spring.flyway.locations adds classpath:db/demo-prototype there); never by tests or any other profile.
-- Built on the decision of the Build Lead of 9 Dec 2026, WITHOUT the approval of the Product Owner or the Business Analyst. The dataset is the prototype's (docs/ui-prototype/02-Leadership-dashboard.html, LCG seed 20261125).
-- Synthetic and labelled: created_by / updated_by are the literal '${BY}'. Work Packs WP-800001 and up, Workers E10000 and up, activities A-10000 and up, fake Camunda keys from 7e12 to 8e12.
-- The file name sorts after R__seed_reference_data_demo_leadership: Flyway orders repeatable files by description, across locations. Repeatable and idempotent; nothing is deleted or changed.
${extra ? extra + '\n' : ''}`;

export function generate() {
  const D = build();
  D.wps.forEach((w, i) => { w.seq = i + 1; });
  const live = D.projects.filter((p) => p.live);
  const dl = dayLines(D);
  const byProj = new Map(D.projects.map((p) => [p.code, p]));
  const files = {};

  // ---- 01 projects, WBS, activities, CBS, plan -------------------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('01_projects', 'projects, WBS, activities, CBS and the weekly plan', "-- SOR labels as the tables carry them (docs/03-sor-matrix.md); health is STORED TEXT taken from the prototype's earned-against-plan rule at week 46 (ASSUMPTION), never computed here.")];
    s.push(insertValues('INSERT INTO bpa.project_job_code (project_ref, job_code_ref, created_by, updated_by)', D.projects.map((p) => `(${q(p.code)}, ${q('JC-' + p.code)}, ${q(BY)}, ${q(BY)})`), 'ON CONFLICT (project_ref) DO NOTHING'));
    s.push(insertValues('INSERT INTO bpa.project_info (project_ref, name, stage, health, created_by, updated_by)', D.projects.map((p) => `(${q(p.code)}, ${q(p.name)}, ${q(p.stage)}, ${q(D.health[p.code])}, ${q(BY)}, ${q(BY)})`), 'ON CONFLICT (project_ref) DO NOTHING'));
    // BPA-148 (ASSUMPTION): the prototype's Yard Construction of each project, set after the insert so a volume that already holds the rows gets it too
    s.push('UPDATE bpa.project_info i SET yard_construction = v.y FROM (VALUES ' + D.projects.map((p) => '(' + q(p.code) + ', ' + q(p.yard) + ')').join(', ') + ") AS v(p, y) WHERE i.project_ref = v.p AND i.created_by = '" + BY + "' AND i.yard_construction IS NULL;");
    const wbsRows = [], actRows = [], cbsAct = [], cbsFc = [], cbsCost = [], plan = [];
    for (const p of D.projects) {
      if (!p.live) { // one placeholder activity, so the list can show the facility type and the CRPO of a project with no Work Pack
        wbsRows.push(`(${q(p.code.slice(3) + '.0.0')}, ${q(p.code)}, ${q(BY)}, ${q(BY)})`);
        actRows.push(`(${q('A-' + (10000 + p.idx * 100 + 90))}, ${q('Facility ' + p.short)}, ${q(p.code.slice(3) + '.0.0')}, ${qn(p.crpo)}, ${q(p.ftype)}, ${q(p.short)}, NULL, NULL, NULL, NULL, ${q(BY)}, ${q(BY)})`);
      }
    }
    for (const a of D.activities) {
      const p = byProj.get(a.proj);
      const ws = D.wps.filter((w) => w.act === a.id);
      const counted = ws.filter((w) => w.status !== 'Draft');
      const budget = Math.max(1, counted.reduce((x, w) => x + w.estT, 0)); // budgeted units = hours of the counted Work Packs, so earned = sum(pct x hours) as in the prototype
      const fac = D.facilities.find((f) => f.code === a.fac);
      wbsRows.push(`(${q(a.wbs)}, ${q(a.proj)}, ${q(BY)}, ${q(BY)})`);
      actRows.push(`(${q(a.id)}, ${q(a.name + ' ' + p.short)}, ${q(a.wbs)}, ${qn(a.fac.endsWith('F2') ? p.crpo + 'B' : p.crpo)}, ${q(p.ftype)}, ${q(fac.name)}, ${q(a.disc)}, DATE '2026-08-10', DATE '2027-01-14', ${num(budget)}, ${q(BY)}, ${q(BY)})`);
      const code = a.cbs + '-' + a.proj;
      cbsAct.push(`(${q(a.id)}, ${q(code)}, ${q(BY)}, ${q(BY)})`);
      const fcMh = budget * 1.25, fcCost = fcMh * 280;
      cbsFc.push(`(${q(code)}, ${num(fcMh)}, ${num(fcCost)}, ${q(BY)}, ${q(BY)})`);
      cbsCost.push(`(${q(code)}, DATE '2026-10-01', ${num(fcCost * 0.14)}, ${q(BY)}, ${q(BY)})`, `(${q(code)}, DATE '2026-11-01', ${num(fcCost * 0.11)}, ${q(BY)}, ${q(BY)})`);
      let prev = 0;
      for (let wk = 30; wk <= 56; wk++) {
        let cum = 0;
        for (const w of ws) cum += w.estT * (w.planPct[wk] || 0) / 100;
        const inc = Math.max(0, cum - prev); prev = Math.max(prev, cum);
        if (inc > 0) plan.push(`(${q(a.id)}, DATE ${q(iso(weekEnd(wk)))}, ${num(inc)}, ${q(BY)}, ${q(BY)})`);
      }
    }
    s.push(insertValues('INSERT INTO bpa.wbs (wbs_ref, project_ref, created_by, updated_by)', wbsRows, 'ON CONFLICT (wbs_ref) DO NOTHING'));
    s.push(insertValues('INSERT INTO bpa.activity (activity_ref, activity_name, wbs_ref, fac_crpo, fac_type, fac_name, discipline, baseline_start, baseline_end, budgeted_units, created_by, updated_by)', actRows, 'ON CONFLICT (activity_ref) DO NOTHING'));
    s.push(insertValues('INSERT INTO bpa.cbs_activity (activity_ref, cbs_code_ref, created_by, updated_by)', cbsAct, 'ON CONFLICT (activity_ref) DO NOTHING'));
    s.push('-- CBS codes are project-specific, "<code>-<project>" (ASSUMPTION: the prototype has one code per discipline; shared codes would add the 72 projects together on every project page).');
    s.push(insertValues('INSERT INTO bpa.cbs_forecast (cbs_code_ref, current_forecast_mh, revised_budget_cost, created_by, updated_by)', cbsFc, 'ON CONFLICT (cbs_code_ref) DO NOTHING'));
    s.push(insertValues('INSERT INTO bpa.cbs_actual_cost (cbs_code_ref, period_month, actual_cost, created_by, updated_by)', cbsCost, 'ON CONFLICT (cbs_code_ref, period_month) DO NOTHING'));
    s.push("-- activity_plan_week: planned hours IN each week ending Thursday, from the prototype's planned % per Work Pack and week (the cumulative plan is the sum of the weeks up to it).");
    s.push(insertValues('INSERT INTO bpa.activity_plan_week (activity_ref, week_ending, planned_hours, created_by, updated_by)', plan, 'ON CONFLICT (activity_ref, week_ending) DO NOTHING'));
    files['01_projects'] = s.join('\n') + '\n';
  }

  // ---- 02 yards, Workers, leave -----------------------------------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('02_workers', 'yards, Workers and approved leave', "-- SOR: myPeople (seeded copy, synthetic; the yard rows are an ASSUMPTION, as in the BPA-139 seed). Rental = agency_flag (ASSUMPTION). Names are \"Worker nnnn\", never a person's name.")];
    const yardRows = D.supervisors.map((y) => `(${q(y.proj + ' Yard ' + (y.id % 2 + 1))}, ${q('E8' + String(y.id + 1).padStart(4, '0'))}, ${q(y.name)}, ${q(BY)}, ${q(BY)})`);
    s.push(insertValues('INSERT INTO bpa.yard (work_location, supervisor_employee_ref, supervisor_name, created_by, updated_by)', yardRows, 'ON CONFLICT (work_location) DO NOTHING'));
    const DEPT_OF_POS = { Painter: 'Painting', Blaster: 'Painting', Electrician: 'Assembly' };
    const workerRows = D.workers.map((w) => {
      const agency = w.et === 'Rental';
      return `(${q(w.badge)}, ${q('EMP-' + w.badge)}, ${q(w.name)}, ${q(w.pos)}, ${q('Grade ' + (1 + w.idx % 3))}, ${agency}, ${q(agency ? 'STRP02' : 'STRP01')}, ${q(DEPT_OF_POS[w.pos] || 'Fabrication')}, ${q(agency ? 'Contractor' : 'Worker')}, ${q(w.proj + ' Yard ' + (w.ys % 2 + 1))}, ${q('G' + (1 + w.idx % 3))}, NULL, ${q(BY)}, ${q(BY)})`;
    });
    s.push(insertValues('INSERT INTO bpa.worker (employee_ref, employee_id, name, role, designation, agency_flag, cost_centre_ref, department_ref, employee_category, work_location, grade, aramco_id, created_by, updated_by)', workerRows, 'ON CONFLICT (employee_ref) DO NOTHING'));
    s.push('-- approved leave 22 to 24 Nov 2026 (inside next week of the demo clock) for the 5 % of Workers the prototype marks as on leave next week');
    const leave = D.workers.filter((w) => w.leaveNext).map((w) => '(' + q(w.badge) + ')');
    s.push(insertFromValues('INSERT INTO bpa.worker_leave (worker_id, leave_from, leave_to, created_by, updated_by)', `SELECT k.id, DATE '2026-11-22', DATE '2026-11-24', ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.worker k ON k.employee_ref = v.ref\nWHERE NOT EXISTS (SELECT 1 FROM bpa.worker_leave x WHERE x.worker_id = k.id AND x.leave_from = DATE '2026-11-22' AND x.leave_to = DATE '2026-11-24')`, 'ref', leave, '', 2000));
    files['02_workers'] = s.join('\n') + '\n';
  }

  // ---- 03 drawings, Work Packs and their release records ----------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('03_workpacks', 'drawings, reservations, Work Packs, phases, schedule and release sign-off', "-- Work Packs have NO Camunda process (a fake process_instance_key from 7e12): tasks on them cannot be completed. The time sheet journey works on the Assigned ones; the Work Pack journey is started on a NEW Work Pack.\n-- E&I phase: the prototype's fourth phase is stored as Engineering, the phase the workpack_phase CHECK has (ASSUMPTION, D3).")];
    const dwg = [], rev = [], resv = [], wpRows = [], phases = [], mats = [], sched = [], sign = [];
    for (const w of D.wps) {
      const d = 'DWG-W' + wpNum(w);
      dwg.push(`(${q(d)}, ${q('Synthetic drawing for ' + wpRef(w))}, ${q(w.proj)}, ${q(BY)}, ${q(BY)})`);
      if (w.rev) {
        rev.push(`(${q(d)}, 'A', 'Superseded', TIMESTAMPTZ '2026-10-20 08:00:00+00', ${q(BY)}, ${q(BY)})`, `(${q(d)}, 'B', ${q(w.dwg)}, TIMESTAMPTZ '2026-11-17 08:00:00+00', ${q(BY)}, ${q(BY)})`);
      } else {
        rev.push(`(${q(d)}, 'A', ${q(w.dwg)}, TIMESTAMPTZ '2026-10-20 08:00:00+00', ${q(BY)}, ${q(BY)})`);
      }
      const mat = MATERIALS[w.seq % 4];
      if (w.mat) resv.push(`(${q(w.traceNo)}, ${q(d)}, ${q(mat)})`);
      const releaseAt = w.released == null ? null : Math.min(REF47 - 24 * HOUR, Date.UTC(2026, 10, 19) + (Math.min(w.released, 46) - 47) * 7 * DAY);
      const touched = w.status === 'Draft' ? REF47 - ((w.seq % 10) + 1) * 24 * HOUR : releaseAt;
      const state = w.status === 'Draft' ? 'NULL' : w.assigned ? "'Assigned'" : "'AwaitingFile'";
      wpRows.push(`(${q(wpRef(w))}, ${q(w.act)}, ${q(d)}, ${q(DEPT[w.disc])}, DATE ${q(iso(weekEnd(w.due)))}, ${q(w.status)}, ${state}, ${7000000000000 + w.seq}, ${ts(touched - 5 * 24 * HOUR)}, ${q(BY)}, ${ts(touched)}, ${q(BY)})`);
      for (const ph of w.phases) phases.push(`(${q(wpRef(w))}, ${q(dbPhase(ph))}, ${num(w.est[ph])})`);
      mats.push(`(${q(wpRef(w))}, ${q(dbPhase(w.phases[0]))}, ${q(mat)})`);
      if (w.status !== 'Draft' && w.scheduled) sched.push(`(${q(wpRef(w))}, DATE ${q(iso(addDays(weekEnd(w.start), -6)))}, DATE ${q(iso(weekEnd(w.start + w.dur - 1)))})`);
      if (w.status !== 'Draft') sign.push(`(${q(wpRef(w))}, ${7300000000000 + w.seq}, ${ts(releaseAt - 6 * HOUR)})`);
    }
    s.push(insertValues('INSERT INTO bpa.drawing (drawing_ref, title, project_ref, created_by, updated_by)', dwg, 'ON CONFLICT (drawing_ref) DO NOTHING'));
    s.push(insertValues('INSERT INTO bpa.drawing_revision (drawing_ref, revision, status, registered_at, created_by, updated_by)', rev, 'ON CONFLICT (drawing_ref, revision) DO NOTHING'));
    s.push('-- material_reservation (D365 F&O PPC): no unique key, so WHERE NOT EXISTS');
    s.push(insertFromValues('INSERT INTO bpa.material_reservation (traceability_number, drawing_ref, material_ref, created_by, updated_by)', `SELECT v.t, v.d, v.m, ${q(BY)}, ${q(BY)} FROM {values}\nWHERE NOT EXISTS (SELECT 1 FROM bpa.material_reservation r WHERE r.traceability_number = v.t AND r.drawing_ref = v.d AND r.material_ref = v.m)`, 't, d, m', resv, '', 2000));
    s.push(insertValues('INSERT INTO bpa.workpack (workpack_number, activity_ref, drawing_ref, department_ref, completion_date, status, assignment_state, process_instance_key, created_at, created_by, updated_at, updated_by)', wpRows, 'ON CONFLICT (workpack_number) DO NOTHING'));
    s.push(insertFromValues('INSERT INTO bpa.workpack_phase (workpack_id, phase, manhours, created_by, updated_by)', `SELECT w.id, v.ph, v.mh, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = v.n`, 'n, ph, mh', phases, 'ON CONFLICT (workpack_id, phase) DO NOTHING', 2000));
    s.push('-- workpack_material: its unique key is deferred (no ON CONFLICT target), so WHERE NOT EXISTS');
    s.push(insertFromValues('INSERT INTO bpa.workpack_material (workpack_id, material_ref, phase, created_by, updated_by)', `SELECT w.id, v.m, v.ph, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = v.n\nWHERE NOT EXISTS (SELECT 1 FROM bpa.workpack_material x WHERE x.workpack_id = w.id AND x.phase = v.ph AND x.material_ref = v.m)`, 'n, ph, m', mats, '', 2000));
    s.push(insertFromValues('INSERT INTO bpa.workpack_schedule (workpack_id, planned_start_date, planned_end_date, scheduled_by, created_by, updated_by)', `SELECT w.id, v.s, v.e, 'production-planner', ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = v.n`, 'n, s, e', sched, 'ON CONFLICT (workpack_id) DO NOTHING', 2000));
    s.push(insertFromValues('INSERT INTO bpa.release_signoff (workpack_id, task_key, decision, signed_off_by, signed_off_at, created_by, updated_by)', `SELECT w.id, v.k, 'Approved', 'project-engineer', v.t, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = v.n`, 'n, k, t', sign, 'ON CONFLICT (task_key) DO NOTHING', 2000));
    s.push(`-- a print for every scheduled Work Pack (a placeholder file: a download is not a real PDF)
INSERT INTO bpa.workpack_print (workpack_id, file, sha256, generated_at, created_by, updated_by)
SELECT w.id, '\\x44454d4f'::bytea, 'demo-prototype-' || w.workpack_number, w.updated_at, ${q(BY)}, ${q(BY)}
FROM bpa.workpack w JOIN bpa.workpack_schedule k ON k.workpack_id = w.id WHERE w.workpack_number LIKE 'WP-8%' AND w.created_by = ${q(BY)}
ON CONFLICT (workpack_id) DO NOTHING;`);
    files['03_workpacks'] = s.join('\n') + '\n';
  }

  // ---- 04 assignments, journal, time sheets -----------------------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('04_assignments', 'assignment files, Worker assignments, journal lines and Digital time sheets', "-- One assignment file per live project. A Work Pack's crew is the prototype's; yard-mates are added where the crew cannot carry the hours (see dayLines in the generator).")];
    const files4 = live.map((p) => `(${q('proto-assignment-' + p.code + '.xlsx')}, ${q('proto-assignment-' + p.code)})`);
    s.push(insertFromValues('INSERT INTO bpa.assignment_file (file_name, sha256, uploaded_by, received_at, outcome, created_by, updated_by)', `SELECT v.f, v.h, 'production-team', TIMESTAMPTZ '2026-11-05 09:00:00+00', 'Accepted', ${q(BY)}, ${q(BY)} FROM {values}\nWHERE NOT EXISTS (SELECT 1 FROM bpa.assignment_file x WHERE x.sha256 = v.h)`, 'f, h', files4, '', 200));
    s.push(`INSERT INTO bpa.hour_journal_header (workpack_id, estimated_manhours, locked, created_by, updated_by)
SELECT w.id, (SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), true, ${q(BY)}, ${q(BY)}
FROM bpa.workpack w WHERE w.workpack_number LIKE 'WP-8%' AND w.assignment_state = 'Assigned' AND w.created_by = ${q(BY)}
ON CONFLICT (workpack_id) DO NOTHING;`);
    const hoursBy = new Map();
    for (const g of dl.groups) { const k = g.wp.no + ':' + g.worker; hoursBy.set(k, (hoursBy.get(k) || 0) + g.hpd * g.days); }
    const asg = [];
    for (const w of D.wps) {
      const set = dl.assigned.get(w.no);
      if (set.size === 0) continue;
      const share = Math.max(8, Math.round(w.estT / Math.max(1, set.size) / 8) * 8);
      for (const i of [...set].sort((a, b) => a - b)) asg.push(`(${w.seq}, ${i}, ${Math.max(share, Math.ceil((hoursBy.get(w.no + ':' + i) || 0) / 8) * 8)})`);
    }
    s.push('-- worker_assignment: (Work Pack number - 800000, Worker badge - 10000, estimated hours)');
    s.push(insertFromValues('INSERT INTO bpa.worker_assignment (workpack_id, worker_id, estimated_hours, assignment_file_id, created_by, updated_by)',
      `SELECT w.id, k.id, v.h, f.id, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n) JOIN bpa.worker k ON k.employee_ref = 'E' || (10000 + v.k)
JOIN bpa.activity ac ON ac.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = ac.wbs_ref JOIN bpa.assignment_file f ON f.sha256 = 'proto-assignment-' || b.project_ref`, 'n, k, h', asg, 'ON CONFLICT (workpack_id, worker_id) DO NOTHING', 3000));
    s.push(`INSERT INTO bpa.worker_assignment_history (worker_assignment_id, workpack_id, worker_id, old_estimated_hours, new_estimated_hours, change_type, source_file, assignment_file_id, created_by, updated_by)
SELECT a.id, a.workpack_id, a.worker_id, 0, a.estimated_hours, 'Added', f.file_name, a.assignment_file_id, ${q(BY)}, ${q(BY)}
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.assignment_file f ON f.id = a.assignment_file_id
WHERE w.workpack_number LIKE 'WP-8%' AND a.created_by = ${q(BY)}
ON CONFLICT (worker_assignment_id, change_type, assignment_file_id) DO NOTHING;
-- one journal line and one time sheet per (Worker, Work Pack); the time sheet needs its journal line
INSERT INTO bpa.hour_journal_line (header_id, worker_id, role, designation, estimated_hours, status, created_by, updated_by)
SELECT h.id, a.worker_id, k.role, k.designation, a.estimated_hours, CASE WHEN w.status = 'Completed' THEN 'Closed' ELSE 'Open' END, ${q(BY)}, ${q(BY)}
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id JOIN bpa.worker k ON k.id = a.worker_id
WHERE w.workpack_number LIKE 'WP-8%' AND a.created_by = ${q(BY)} ON CONFLICT (header_id, worker_id) DO NOTHING;
INSERT INTO bpa.digital_timesheet (worker_id, workpack_id, journal_line_id, project_ref, wbs_ref, activity_ref, cbs_code_ref, cost_centre_ref, created_by, updated_by)
SELECT a.worker_id, a.workpack_id, jl.id, b.project_ref, b.wbs_ref, w.activity_ref, c.cbs_code_ref, k.cost_centre_ref, ${q(BY)}, ${q(BY)}
FROM bpa.worker_assignment a JOIN bpa.workpack w ON w.id = a.workpack_id JOIN bpa.hour_journal_header h ON h.workpack_id = w.id
JOIN bpa.hour_journal_line jl ON jl.header_id = h.id AND jl.worker_id = a.worker_id JOIN bpa.worker k ON k.id = a.worker_id
JOIN bpa.activity ac ON ac.activity_ref = w.activity_ref JOIN bpa.wbs b ON b.wbs_ref = ac.wbs_ref LEFT JOIN bpa.cbs_activity c ON c.activity_ref = w.activity_ref
WHERE w.workpack_number LIKE 'WP-8%' AND a.created_by = ${q(BY)} ON CONFLICT (worker_id, workpack_id) DO NOTHING;`);
    files['04_assignments'] = s.join('\n') + '\n';
  }

  // ---- 05 submissions, decisions, day-level lines -----------------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('05_hours', 'hour submissions, decisions and the day-level time sheet lines', "-- A prototype line (Work Pack, week, hours, status) becomes one submission and, per Worker, one line per day (ASSUMPTION: see dayLines in the generator). Status mapping: Approved; With Timekeeper / Production Supervisor / PPC Team = Submitted at that stage; Returned; Draft (no submission).\n-- Weeks 47 (to Thursday 19 Nov) and 48 (Sunday and Monday only, the days that have passed at the demo clock 23 Nov 2026).")];
    const subs = [], decs = [], lineRows = [];
    let task = 0;
    const round = new Map();
    const lineGroups = new Map();
    for (const g of dl.groups) { const k = g.wp.no + ':' + g.week; if (!lineGroups.has(k)) lineGroups.set(k, []); lineGroups.get(k).push(g); }
    for (const ln of [...D.lines].sort((a, b) => a.week - b.week || (a.wp.no < b.wp.no ? -1 : 1))) {
      const w = ln.wp, groups = lineGroups.get(w.no + ':' + ln.week) || [];
      if (!groups.length) continue;
      const draft = ln.st === 'Draft';
      const status = ln.st === 'Approved' ? 'Approved' : ln.st === 'Returned' ? 'Returned' : draft ? 'Draft' : 'Submitted';
      let rd = 0;
      if (!draft) {
        rd = (round.get(w.no) || 0) + 1; round.set(w.no, rd);
        const ref = ln.week === 48 ? REF48 : REF47, floor = ln.week === 48 ? Date.UTC(2026, 10, 22, 6) : Date.UTC(2026, 10, 15, 6);
        const at = (hoursBefore) => Math.max(floor, ref - hoursBefore * HOUR);
        let stage = 'Closed', outcome = 'Approved', subAt, steps = []; // steps: [step, decision, reason, decidedAt]
        if (ln.st === 'Approved') {
          if (ln.week <= 46) {
            subAt = weekEnd(ln.week).getTime() + 8 * HOUR;
            steps = [['Timekeeper', 'Validated', null, subAt + 12 * HOUR], ['ProductionSupervisor', 'Approved', null, subAt + 26 * HOUR], ['Ppc', 'Approved', null, subAt + 40 * HOUR]];
          } else {
            subAt = at(72);
            steps = [['Timekeeper', 'Validated', null, at(48)], ['ProductionSupervisor', 'Approved', null, at(32)], ['Ppc', 'Approved', null, at(16)]];
          }
        } else if (ln.st === 'With Timekeeper') {
          stage = 'Timekeeper'; outcome = null; subAt = at(ln.wait);
        } else if (ln.st === 'With Production Supervisor') {
          stage = 'ProductionSupervisor'; outcome = null; subAt = at(ln.wait + 24); steps = [['Timekeeper', 'Validated', null, at(ln.wait)]];
        } else if (ln.st === 'With PPC Team') {
          stage = 'Ppc'; outcome = null; subAt = at(ln.wait + 48); steps = [['Timekeeper', 'Validated', null, at(ln.wait + 24)], ['ProductionSupervisor', 'Approved', null, at(ln.wait)]];
        } else { // Returned
          outcome = 'Returned'; const by = STEP[ln.ret.by]; subAt = at(ln.wait + 48);
          const order = ['Timekeeper', 'ProductionSupervisor', 'Ppc'];
          steps = order.slice(0, order.indexOf(by)).map((st, i) => [st, st === 'Timekeeper' ? 'Validated' : 'Approved', null, at(ln.wait + 40 - 8 * i)]);
          steps.push([by, 'Returned', ln.ret.reason, at(ln.wait)]);
        }
        subs.push(`(${w.seq}, ${rd}, ${ts(subAt)}, ${q(stage)}, ${qn(outcome)})`);
        for (const [step, decision, reason, when] of steps) decs.push(`(${w.seq}, ${rd}, ${q(step)}, ${q(decision)}, ${qn(reason)}, ${7200000000000 + (++task)}, ${q(STEP_USER[step])}, ${ts(Math.max(when, subAt))})`);
        if (ln.ret && ln.ret.times === 2) subs.push(`(${w.seq}, ${100 + rd}, ${ts(subAt - 72 * HOUR)}, 'Closed', 'Returned')`); // a second return of the same Work Pack, with no lines of its own
      }
      for (const g of groups) lineRows.push(`(${w.seq}, ${g.worker}, ${ln.week}, ${PHASE_CODE[dbPhase(ln.phase)]}, ${g.hpd}, ${g.days}, ${STATUS_CODE[status]}, ${rd || 'NULL'})`);
    }
    s.push("-- hours_submission: (Work Pack number - 800000, round, submitted_at, stage, outcome); one per Work Pack and week that was sent. process_instance_key = 7.1e12 + Work Pack number - 800000 (fake, as the Work Pack's).");
    s.push(insertFromValues('INSERT INTO bpa.hours_submission (workpack_id, process_instance_key, round_no, submitted_by, submitted_at, stage, outcome, created_by, updated_by)',
      `SELECT w.id, 7100000000000 + v.n, v.r, 'supervisor', v.t, v.stage, v.outcome, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n)`, 'n, r, t, stage, outcome', subs, 'ON CONFLICT (process_instance_key, round_no) DO NOTHING', 2000));
    s.push('-- hours_decision: (Work Pack number - 800000, round, step, decision, reason, task_key, decided_by, decided_at); legal combinations only, a reason where one is required');
    s.push(insertFromValues('INSERT INTO bpa.hours_decision (hours_submission_id, step, decision, reason, task_key, decided_by, decided_at, created_by, updated_by)',
      `SELECT hs.id, v.step, v.decision, v.reason, v.k, v.by, v.t, ${q(BY)}, ${q(BY)} FROM {values} JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n) JOIN bpa.hours_submission hs ON hs.workpack_id = w.id AND hs.round_no = v.r`, 'n, r, step, decision, reason, k, by, t', decs, 'ON CONFLICT (task_key) DO NOTHING', 2000));
    s.push('-- digital_timesheet_line, one row per Worker, day and phase, expanded from (Work Pack number - 800000, Worker badge - 10000, week, phase, hours a day, days, status, round).\n-- phase 0 Engineering, 1 Cutting, 2 Welding, 3 Finishing; status 0 Draft, 1 Submitted, 2 Approved, 3 Returned; days run from the Sunday of the week (Sunday to Thursday).');
    s.push(insertFromValues('INSERT INTO bpa.digital_timesheet_line (digital_timesheet_id, work_date, phase, hours, status, hours_submission_id, entry_source, created_by, updated_by)',
      `SELECT t.id, DATE '2026-11-19' + (v.wk - 47) * 7 - 4 + d.i, (ARRAY['Engineering', 'Cutting', 'Welding', 'Finishing'])[v.ph + 1], v.hpd, (ARRAY['Draft', 'Submitted', 'Approved', 'Returned'])[v.st + 1], hs.id, 'Form', ${q(BY)}, ${q(BY)}
FROM {values} CROSS JOIN LATERAL generate_series(0, v.days - 1) AS d(i)
JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n) JOIN bpa.worker k ON k.employee_ref = 'E' || (10000 + v.k)
JOIN bpa.digital_timesheet t ON t.workpack_id = w.id AND t.worker_id = k.id LEFT JOIN bpa.hours_submission hs ON hs.workpack_id = w.id AND hs.round_no = v.rd`, 'n, k, wk, ph, hpd, days, st, rd', lineRows, 'ON CONFLICT DO NOTHING', 4000));
    files['05_hours'] = s.join('\n') + '\n';
  }

  // ---- 06 progress -------------------------------------------------------------------------------------------------------------------------------------------------------------
  {
    const s = [header('06_progress', 'progress periods, Work Pack and activity progress, retractions and the FMS completion report', "-- Weeks 33 to 46 Locked, week 47 CutOff (the open week of the dashboard). The prototype's per-project \"reopened week\" events are not seeded: a progress period is one row per week for the whole portal (ASSUMPTION).")];
    const periods = [];
    for (let wk = 33; wk <= 47; wk++) {
      const e = weekEnd(wk).getTime(), locked = wk <= 46;
      periods.push(`(DATE ${q(iso(weekEnd(wk)))}, ${ts(e + 20 * HOUR + 59 * 60000)}, ${q(locked ? 'Locked' : 'CutOff')}, ${locked ? ts(e + 29 * HOUR) : 'NULL'}, ${locked ? "'project-manager'" : 'NULL'}, ${locked ? ts(e + 28 * HOUR) : 'NULL'}, ${7400000000000 + wk}, ${q(BY)}, ${q(BY)})`);
    }
    s.push(insertValues('INSERT INTO bpa.progress_period (week_ending, cut_off_at, status, locked_at, week_approved_by, week_approved_at, process_instance_key, created_by, updated_by)', periods, 'ON CONFLICT (week_ending) DO NOTHING'));
    const prog = [], retr = [], fms = [];
    for (const w of D.wps) {
      if (w.status !== 'In Progress' && w.status !== 'Completed') continue;
      let prev = 0;
      const last = w.status === 'Completed' ? Math.min(46, w.start + w.dur - 1) : 46;
      for (let wk = Math.max(33, w.start); wk <= last; wk++) {
        const a = w.earnedPct[wk] == null ? 0 : w.earnedPct[wk];
        prog.push(`(${w.seq}, ${wk}, ${num(Math.min(100, a + (a < 100 ? 1 : 0)))}, ${num(a)}, ${num(prev)}, 'Accepted')`);
        prev = a;
      }
      if (w.status === 'In Progress' && w.start <= 47) { // the open week has the FMS report only: reported %, nothing approved yet
        const rep = Math.min(100, Math.round((47 - w.start + 1) / w.dur * 100 * w.pace));
        prog.push(`(${w.seq}, 47, ${num(Math.max(rep, prev))}, NULL, ${num(prev)}, NULL)`);
      }
      if (w.retraction && w.start <= 46 && prev > 10) retr.push(`(${w.seq}, ${7500000000000 + w.seq}, ${num(prev - 10)})`);
      if (w.fmsNotRead) fms.push(`(${w.seq})`);
    }
    s.push("-- workpack_progress: (Work Pack number - 800000, week, reported %, approved % or NULL, previous %, rule result). previous % is the last Locked week's.");
    s.push(insertFromValues('INSERT INTO bpa.workpack_progress (workpack_id, progress_period_id, reported_pct, approved_pct, previous_pct, rule_result, approved_by, approved_at, created_by, updated_by)',
      `SELECT w.id, p.id, v.rep, v.app, v.prev, v.rule, CASE WHEN v.app IS NULL THEN NULL ELSE 'ppc-team' END, CASE WHEN v.app IS NULL THEN NULL ELSE p.cut_off_at + interval '4 hours' END, ${q(BY)}, ${q(BY)}
FROM {values} JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n) JOIN bpa.progress_period p ON p.week_ending = DATE '2026-11-19' + (v.wk - 47) * 7`, 'n, wk, rep, app, prev, rule', prog, 'ON CONFLICT (workpack_id, progress_period_id) DO NOTHING', 3000));
    s.push(`-- activity_progress: computed with the EarnedManhoursService formula, so the stored values are consistent by construction (docs/data-model.md 13.3), as the BPA-139 seed does.
-- Counted Work Packs: Released, In Progress, Completed. A Work Pack's % is this week's approved_pct, else the last Locked week's, else 0; its weight is the sum of its phase manhours.
INSERT INTO bpa.activity_progress (activity_ref, progress_period_id, actual_pct, budgeted_units, earned_manhours, created_by, updated_by)
WITH wp AS (
    SELECT w.id, w.activity_ref, coalesce((SELECT sum(p.manhours) FROM bpa.workpack_phase p WHERE p.workpack_id = w.id), 0) AS weight
    FROM bpa.workpack w WHERE w.workpack_number LIKE 'WP-8%' AND w.created_by = ${q(BY)} AND w.status IN ('Released', 'In Progress', 'Completed')),
pct AS (
    SELECT pp.id AS period_id, wp.activity_ref, wp.weight,
           coalesce(cur.approved_pct,
                    (SELECT l.approved_pct FROM bpa.workpack_progress l JOIN bpa.progress_period lp ON lp.id = l.progress_period_id
                      WHERE l.workpack_id = wp.id AND lp.status = 'Locked' AND lp.week_ending < pp.week_ending AND l.approved_pct IS NOT NULL
                      ORDER BY lp.week_ending DESC LIMIT 1), 0) AS pct
    FROM bpa.progress_period pp CROSS JOIN wp
    LEFT JOIN bpa.workpack_progress cur ON cur.workpack_id = wp.id AND cur.progress_period_id = pp.id)
SELECT p.activity_ref, p.period_id,
       CASE WHEN sum(p.weight) = 0 THEN 0.00 ELSE round(sum(p.pct * p.weight) / sum(p.weight), 2) END,
       a.budgeted_units,
       CASE WHEN a.budgeted_units IS NULL THEN NULL WHEN sum(p.weight) = 0 THEN 0.00 ELSE round(sum(p.pct * p.weight) * a.budgeted_units / (sum(p.weight) * 100), 2) END,
       ${q(BY)}, ${q(BY)}
FROM pct p JOIN bpa.activity a ON a.activity_ref = p.activity_ref GROUP BY p.period_id, p.activity_ref, a.budgeted_units
ON CONFLICT (activity_ref, progress_period_id) DO NOTHING;`);
    s.push("-- a few waiting retractions (on the Work Pack's week 46 progress), ASSUMPTION for the reason text");
    s.push(insertFromValues('INSERT INTO bpa.progress_retraction (workpack_progress_id, requested_by, reason, approved_pct, decision, decision_reason, decided_by, decided_at, task_key, created_by, updated_by)',
      `SELECT g.id, 'production-supervisor', 'Synthetic: progress entered against the wrong Work Pack', v.pct, NULL, NULL, NULL, NULL, v.k, ${q(BY)}, ${q(BY)}
FROM {values} JOIN bpa.workpack w ON w.workpack_number = 'WP-' || (800000 + v.n) JOIN bpa.progress_period p ON p.week_ending = DATE '2026-11-12' JOIN bpa.workpack_progress g ON g.workpack_id = w.id AND g.progress_period_id = p.id`, 'n, k, pct', retr, 'ON CONFLICT (task_key, workpack_progress_id) DO NOTHING', 500));
    s.push(`-- one FMS completion report for week 47, with a row the portal could not read for each Work Pack the prototype marks "FMS not read"
INSERT INTO bpa.completion_report (progress_period_id, file_name, sha256, uploaded_by, received_at, created_by, updated_by)
SELECT p.id, 'proto-fms-week47.xlsx', 'proto-fms-week47', 'ppc-team', TIMESTAMPTZ '2026-11-19 03:00:00+00', ${q(BY)}, ${q(BY)}
FROM bpa.progress_period p WHERE p.week_ending = DATE '2026-11-19'
  AND NOT EXISTS (SELECT 1 FROM bpa.completion_report c WHERE c.sha256 = 'proto-fms-week47');`);
    s.push(insertFromValues('INSERT INTO bpa.completion_report_row (completion_report_id, row_number, workpack_number, completion_pct_raw, actual_hours_raw, outcome, source, created_by, updated_by)',
      `SELECT c.id, v.n, 'WP-' || (800000 + v.n), '40', '10', 'Completion % is below the approved %', 'FMS', ${q(BY)}, ${q(BY)}
FROM {values} JOIN bpa.completion_report c ON c.sha256 = 'proto-fms-week47'
WHERE NOT EXISTS (SELECT 1 FROM bpa.completion_report_row x WHERE x.completion_report_id = c.id AND x.workpack_number = 'WP-' || (800000 + v.n))`, 'n', fms, '', 500));
    s.push('-- Fresh statistics for the planner after the bulk load (the dashboard reads join these tables).', 'ANALYZE bpa.digital_timesheet_line;', 'ANALYZE bpa.digital_timesheet;', 'ANALYZE bpa.hours_submission;', 'ANALYZE bpa.hours_decision;', 'ANALYZE bpa.workpack;', 'ANALYZE bpa.workpack_phase;', 'ANALYZE bpa.activity;', 'ANALYZE bpa.wbs;', 'ANALYZE bpa.workpack_progress;', 'ANALYZE bpa.activity_progress;');
    files['06_progress'] = s.join(String.fromCharCode(10)) + String.fromCharCode(10);
  }
  return { files, D, dl };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// 4. Write or check
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const FILE = (n) => `R__seed_reference_data_demo_prototype_${n}.sql`;
function main() {
  const { files, D, dl } = generate();
  const check = process.argv.includes('--check');
  if (!check) fs.mkdirSync(OUT_DIR, { recursive: true });
  let bad = 0, total = 0;
  for (const [n, text] of Object.entries(files)) {
    const f = path.join(OUT_DIR, FILE(n));
    total += text.length;
    if (check) {
      const now = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : null;
      if (now !== text) { console.error('differs: ' + path.relative(process.cwd(), f)); bad++; }
    } else {
      fs.writeFileSync(f, text);
      console.log(FILE(n), (text.length / 1024).toFixed(0) + ' KB');
    }
  }
  if (check) {
    const extra = fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR).filter((x) => x.endsWith('.sql') && !Object.keys(files).some((n) => FILE(n) === x)) : [];
    extra.forEach((x) => { console.error('not generated: ' + x); bad++; });
    if (bad) { console.error('run: node scripts/gen-prototype-dataset.mjs'); process.exit(1); }
    console.log('generated files are current (' + createHash('sha256').update(Object.values(files).join('')).digest('hex').slice(0, 12) + ')');
    return;
  }
  console.log(`total ${(total / 1048576).toFixed(2)} MB; ${D.projects.length} projects, ${D.wps.length} Work Packs, ${D.workers.length} Workers, ${dl.groups.length} line groups, ${(100 * dl.kept / dl.wanted).toFixed(0)}% of the prototype's hours kept`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
