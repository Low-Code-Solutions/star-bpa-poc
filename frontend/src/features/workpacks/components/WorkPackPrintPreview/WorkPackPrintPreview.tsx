import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ChecksPanel } from '@/components/common/ChecksPanel';
import { Icon } from '@/components/common/Icon';
import { PageHeader } from '@/components/common/PageHeader';
import { Toast } from '@/components/common/Toast';
import { QueryStatus } from '@/components/common/StateView';
import { useTrail } from '@/features/navigation/TrailContext';
import { AccessDenied } from '@/pages/AccessDenied';
import type { Api } from '@/services/apiClient';
import { useWorkPackList } from '../../hooks/useWorkPackList';
import { getWorkPackPrint, type PrintResult } from '../../services/workpackService';

const NOT_AVAILABLE = 'Workpack print not available';
const NOT_FOUND = 'Work Pack not found';

/** The answer of the backend that means "not scheduled yet" (BPA-10: a 404 with this problem detail). Other failures are errors, not a failed check. */
const isNotScheduled = (r: PrintResult) => !r.ok && r.status === 404 && r.detail === NOT_AVAILABLE;
const isNotFound = (r: PrintResult) => !r.ok && r.status === 404 && r.detail === NOT_FOUND;
const isRefused = (r: PrintResult) => !r.ok && r.status === 403;
const isFailure = (r: PrintResult) => !r.ok && !isNotScheduled(r) && !isNotFound(r) && !isRefused(r);

/**
 * BPA-134: the print preview. The preview is the backend PDF (GET /api/v1/workpacks/{n}/print) in an iframe, the browser's viewer (C16, ADR 0004, ADR 0012), beside the template's
 * Checks panel: "Scheduled" passes with "Print available", or fails with "No print before the Work Pack is scheduled" when the backend answers 404 "Workpack print not available",
 * and "Download PDF" is then disabled. A 403 shows the access page, "Work Pack not found" its own text, any other failure the error state with "Try again" (BPA-137).
 * The backend's group check is the real control; the route only hides the page.
 */
export function WorkPackPrintPreview({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const query = useQuery({
    queryKey: ['workpacks', 'print', workpackNumber],
    queryFn: () => getWorkPackPrint(api, workpackNumber),
    gcTime: 0, // a stored print never changes, but the blob must not outlive the screen
  });
  const [notice, setNotice] = useState<string | null>(null);
  const project = useWorkPackList(api, {}).data?.find((w) => w.workpackNumber === workpackNumber)?.projectRef;
  useTrail([
    { label: 'Work Packs', to: '/workpacks' },
    { label: 'Print Work Packs', to: '/workpacks/print' },
    { label: 'Work Pack print' },
  ]);
  const result = query.data;
  const blob = result?.ok ? result.blob : null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);

  if (result && isRefused(result)) {
    return <AccessDenied />;
  }
  const scheduled = result?.ok === true;
  const download = () => {
    if (!url) {
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = `${workpackNumber}.pdf`;
    link.click();
    setNotice(`${workpackNumber} print downloaded (PDF).`); // the prototype's banner (BPA-146)
  };

  return (
    <>
      <PageHeader
        title="Work Pack print"
        subtitle={project ? `${workpackNumber} · ${project} · PDF` : `${workpackNumber} · PDF`}
        icon="wp"
      />
      <Toast message={notice} onDismiss={() => setNotice(null)} />
      <QueryStatus query={query} isFailed={isFailure} />
      {result && !isFailure(result) && isNotFound(result) ? <p>{NOT_FOUND}</p> : null}
      {result && !isFailure(result) && !isNotFound(result) ? (
        <>
          <div className="print-preview">
            <section aria-label="Print preview" className="print-preview__section">
              <h2 className="print-preview__title">
                <span className="print-preview__tile" aria-hidden="true">
                  <Icon name="wp" size={20} strokeWidth={1.8} />
                </span>
                Print preview
              </h2>
              <div className="print-preview__frame">
                {url ? (
                  <iframe title={`Workpack print ${workpackNumber}`} src={url} className="print-preview__pdf" />
                ) : (
                  <p className="print-preview__none">No print yet</p>
                )}
              </div>
            </section>
            <ChecksPanel
              checks={[
                {
                  label: 'Scheduled',
                  ok: scheduled,
                  detail: scheduled ? 'Print available' : 'No print before the Work Pack is scheduled',
                },
                { label: 'Assignment files', ok: true, detail: 'Open for this Work Pack once the print is stored' },
              ]}
            />
          </div>
          <div className="print-preview__actions">
            <button type="button" className="print-preview__download" disabled={!scheduled} onClick={download}>
              Download PDF
            </button>
            <Link to="/workpacks/print" className="print-preview__back">
              Back
            </Link>
          </div>
        </>
      ) : null}
    </>
  );
}
