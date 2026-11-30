import { Link } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';

/**
 * "You don't have access to this page" with a link to the Dashboard (BPA-126 scenario 7). Shown by the module route guard, by ProtectedRoute for a group that may not enter,
 * and by a page whose read answered 403. ASSUMPTION for the look: no template shows it, so it is the shell's page header. The backend's 403 is the real check (ADR 0004).
 */
export function AccessDenied() {
  return (
    <>
      <PageHeader title="You don't have access to this page" icon="lock" />
      <p>
        <Link to="/">Dashboard</Link>
      </p>
    </>
  );
}
