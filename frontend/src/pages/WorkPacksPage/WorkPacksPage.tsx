import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ExportButton, RangePill, dataAsOf } from '@/components/common/ListHeaderTools';
import { PageHeader } from '@/components/common/PageHeader';
import { ToolPill } from '@/components/common/ToolPill';
import { Toast } from '@/components/common/Toast';
import { useAuth } from '@/context/AuthContext';
import { isoWeek } from '@/features/dashboard/reports/progress';
import { toCsv } from '@/features/dashboard/reports/csv';
import { openWeek } from '@/features/dashboard/sections';
import { canOpenSubPage, canStartWorkPack } from '@/features/navigation/navigation';
import { useTrail } from '@/features/navigation/TrailContext';
import { useBusinessDate } from '@/features/reference-data';
import { WorkPackList } from '@/features/workpacks';
import { inRange, visibleWorkPacks } from '@/features/workpacks/components/WorkPackList/WorkPackList';
import { useWorkPackList } from '@/features/workpacks/hooks/useWorkPackList';
import type { Api } from '@/services/apiClient';
import { saveBlob } from '@/utils/download';

/**
 * BPA-72: the Work Packs list, read only. BPA-126: the template's page header and breadcrumb. BPA-146: the subtitle counts the Work Packs of the user's projects. BPA-148 (Ahsan, 11 Dec 2026): as the
 * prototype draws it (docs/ui-prototype/10-Persona-PPC-tma.html): "Data as of … · Week n open", the date range and a download at the right of the header, and the page's tools beside the search: "Create Work Pack"
 * (opens the creation screen, `/workpacks/new`, for the Time & Method Analyst), "Print Work Packs" (`/workpacks/print`, the same persona) and "Schedule" (the Production Planner), each only for the persona that may open it.
 */
export function WorkPacksPage({ api }: { api: Api }) {
  const { me } = useAuth();
  const groups = useMemo(() => me?.groups ?? [], [me]);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null); // null: the open week is shown and nothing is narrowed
  useTrail([{ label: 'Work Packs', to: '/workpacks' }]);
  const navigate = useNavigate();
  const [notice, setNotice] = useState<string | null>((useLocation().state as { notice?: string } | null)?.notice ?? null); // "Work Pack created as Draft" from the creation screen
  const today = useBusinessDate(api);
  const week = today ? openWeek(today) : undefined;
  const read = useWorkPackList(api, {});
  const visible = useMemo(
    () => visibleWorkPacks(read.data ?? [], groups).filter((r) => inRange(r, range)),
    [read.data, groups, range],
  );
  const subtitle =
    read.data == null ? 'Your assigned projects only' : `Your assigned projects only · ${visible.length} Work Packs`;
  const exportRows = () => {
    const csv = toCsv(
      [
        'Work Pack',
        'Project',
        'Project name',
        'Discipline',
        'Status',
        'Estimate (h)',
        'Progress (%)',
        'Planned start',
        'Planned end',
      ],
      visible.map((r) => [
        r.workpackNumber,
        r.projectRef,
        r.projectName ?? '',
        r.discipline ?? '',
        r.status,
        r.estimatedHours ?? '',
        Math.round(Number(r.approvedPct ?? 0)),
        r.plannedStartDate ?? '',
        r.plannedEndDate ?? '',
      ]),
    );
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `work-packs-${today ?? 'export'}.csv`);
  };
  const tools = (
    <>
      {canStartWorkPack(groups) ? <ToolPill icon="plus" label="Create Work Pack" to="/workpacks/new" /> : null}
      {canOpenSubPage(groups, 'print') ? <ToolPill icon="print" label="Print Work Packs" to="/workpacks/print" /> : null}
      {canOpenSubPage(groups, 'schedule') ? <ToolPill icon="calendar" label="Schedule" to="/workpacks/schedule" /> : null}
    </>
  );
  return (
    <>
      <PageHeader
        title="Work Packs"
        subtitle={subtitle}
        icon="wp"
        meta={`Data as of ${dataAsOf()}${week ? ` · Week ${isoWeek(week.to)} open` : ''}`}
        actions={
          <>
            <RangePill range={range} fallback={week} onChange={setRange} />
            <ExportButton label="Download Work Packs (CSV)" onClick={exportRows} disabled={visible.length === 0} />
          </>
        }
      />
      <Toast
        message={notice}
        onDismiss={() => {
          setNotice(null);
          navigate('.', { replace: true, state: null });
        }}
      />
      <WorkPackList api={api} groups={groups} range={range} tools={tools} />
    </>
  );
}
