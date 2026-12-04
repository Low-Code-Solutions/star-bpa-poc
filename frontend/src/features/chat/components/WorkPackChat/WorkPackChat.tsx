import type { Api } from '@/services/apiClient';
import { ChatThread } from '../ChatThread';

/** The Chat tab of a Work Pack (BPA-147 checkpoint 4): the Work Pack's thread (see ChatThread). */
export function WorkPackChat({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  return <ChatThread api={api} target={{ kind: 'WorkPack', workpackNumber }} />;
}
