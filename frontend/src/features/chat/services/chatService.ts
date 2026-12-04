import type { Api } from '@/services/apiClient';
import type { ChatMessage } from '@/types/api';

/** The messages of a Work Pack's thread after `afterSeq` (0 is all), page by page until the last (BPA-147 checkpoint 4). Throws when a call fails, so the tab shows its error state. */
export async function getWorkPackChat(
  api: Api,
  workpackNumber: string,
  afterSeq = 0,
): Promise<{ threadId?: string; messages: ChatMessage[] }> {
  const messages: ChatMessage[] = [];
  let threadId: string | undefined;
  let after = afterSeq;
  for (;;) {
    const { data } = await api.GET('/api/v1/workpacks/{workpackNumber}/chat', {
      params: { path: { workpackNumber }, query: { afterSeq: after, limit: 100 } },
    });
    if (!data || !Array.isArray(data.messages)) {
      throw new Error('The chat could not be loaded');
    }
    threadId = data.threadId ?? threadId;
    messages.push(...data.messages);
    if (!data.hasMore || data.messages.length === 0) {
      return { threadId, messages };
    }
    after = data.messages[data.messages.length - 1].seq;
  }
}

/** What a send came to: the stored message, or the words to show (the server's own text for a refused message or a rate limit, ours for anything else). */
export type SendResult = { ok: true; message: ChatMessage } | { ok: false; text: string };

const FAILED = 'We couldn’t send your message.';

/** POST a message to the Work Pack's thread. The same `clientRef` sent again stores nothing and answers the first message, so "Try again" cannot post twice. */
export async function sendWorkPackChat(api: Api, workpackNumber: string, body: string, clientRef: string): Promise<SendResult> {
  try {
    const { data, error, response } = await api.POST('/api/v1/workpacks/{workpackNumber}/chat/messages', {
      params: { path: { workpackNumber } },
      body: { body, clientRef },
    });
    if (data) {
      return { ok: true, message: data };
    }
    const detail = (error as { detail?: string } | undefined)?.detail;
    return { ok: false, text: (response.status === 400 || response.status === 429) && detail ? detail : FAILED };
  } catch {
    return { ok: false, text: FAILED };
  }
}

/** POST the read marker of a thread up to `upToSeq` (the server never lowers it). Best effort: a failure leaves the thread unread until the next visit. */
export async function markThreadRead(api: Api, threadId: string, upToSeq: number): Promise<void> {
  try {
    await api.POST('/api/v1/chat/threads/{threadId}/read', { params: { path: { threadId } }, body: { upToSeq } });
  } catch {
    // the thread stays unread
  }
}

/** GET /api/v1/chat/people: the usernames one may message (every portal user but oneself). An empty list when the call fails: the picker is a convenience, so typing and sending go on without it. */
export async function getChatPeople(api: Api): Promise<string[]> {
  try {
    const { data } = await api.GET('/api/v1/chat/people');
    return Array.isArray(data) ? data.map((p) => p.username) : [];
  } catch {
    return [];
  }
}
