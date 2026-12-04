import { PageHeader } from '@/components/common/PageHeader';
import { MessagesView } from '@/features/chat/components/MessagesView';
import { useTrail } from '@/features/navigation/TrailContext';
import type { Api } from '@/services/apiClient';

/** BPA-147 checkpoint 5: the Messages page, the conversations of the user (see MessagesView). Not for a leadership-only user: the route is wrapped in ModuleRoute and the backend answers 403. */
export function MessagesPage({ api }: { api: Api }) {
  useTrail([{ label: 'Messages', to: '/messages' }]);
  return (
    <>
      <PageHeader title="Messages" subtitle="Conversations with other personas and Work Pack threads" icon="chat" />
      <MessagesView api={api} />
    </>
  );
}
