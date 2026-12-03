import { Link } from 'react-router';
import { Icon, type IconName } from '@/components/common/Icon';

/**
 * A tool of a page toolbar as the prototype draws it (Work Packs: Create Work Pack, Print Work Packs, Schedule, Worker assignments): a 40 px pill with an icon and a label. A link when it
 * opens a page (`to`), a button when it acts (`onClick`). BPA-146.
 */
export function ToolPill({ icon, label, to, onClick }: { icon: IconName; label: string; to?: string; onClick?: () => void }) {
  const body = (
    <>
      <Icon name={icon} size={16} />
      {label}
    </>
  );
  return to ? (
    <Link className="tool-pill" to={to}>
      {body}
    </Link>
  ) : (
    <button type="button" className="tool-pill" onClick={onClick}>
      {body}
    </button>
  );
}
