import { useState } from 'react';
import { ListTable, type ListRow } from '@/components/common/ListTable';
import { Pager } from '@/components/common/Pager';
import { SectionPanel } from '@/components/common/SectionPanel';
import type { IconName } from '@/components/common/Icon';

/** Rows a section shows at a time (BPA-131 scenario 4: "rows 1-8 of 22 with Next"). */
export const SECTION_PAGE_SIZE = 8;

/**
 * One section of the project page (BPA-131): a SectionPanel (heading id = the anchor the side menu scrolls to: the figures are synthetic WireMock data, with no chip) with the template's
 * table, eight rows a page and the pager "x-y of n".
 */
export function ProjectSection({
  id,
  title,
  icon,
  columns,
  rows,
}: {
  id: string;
  title: string;
  icon: IconName;
  columns: string[];
  rows: ListRow[];
}) {
  const [requested, setPage] = useState(0);
  const page = Math.min(requested, Math.max(0, Math.ceil(rows.length / SECTION_PAGE_SIZE) - 1));
  const shown = rows.slice(page * SECTION_PAGE_SIZE, (page + 1) * SECTION_PAGE_SIZE);
  return (
    <SectionPanel id={id} title={title} icon={icon}>
      <ListTable label={title} columns={columns} rows={shown} empty="No rows" />
      <Pager page={page} total={rows.length} pageSize={SECTION_PAGE_SIZE} onChange={setPage} />
    </SectionPanel>
  );
}
