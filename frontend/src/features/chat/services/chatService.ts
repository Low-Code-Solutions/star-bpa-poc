import type { Api } from '@/services/apiClient';
import type { ChatMessage, ChatThreadSummary } from '@/types/api';

/** A conversation: the thread of a Work Pack, or the direct thread with one other user (BPA-147 checkpoint 5). */
export type ChatTarget = { kind: 'WorkPack'; workpackNumber: string } | { kind: 'Direct'; peer: string };

/** The messages of a conversation after `afterSeq` (0 is all), page by page until the last (BPA-147). Throws when a call fails, so the view shows its error state. */
export async function getChat(
  api: Api,
  target: ChatTarget,
  afterSeq = 0,
): Promise<{ threadId?: string; messages: ChatMessage[] }> {
  const messages: ChatMessage[] = [];
  let threadId: string | undefined;
  let after = afterSeq;
  for (;;) {
    const query = { afterSeq: after, limit: 100 };
    const { data } =
      target.kind === 'WorkPack'
        ? await api.GET('/api/v1/workpacks/{workpackNumber}/chat', {
            params: { path: { workpackNumber: target.workpackNumber }, query },
          })
        : await api.GET('/api/v1/chat/direct/{username}', { params: { path: { username: target.peer }, query } });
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

/** POST a message to the conversation. The same `clientRef` sent again stores nothing and answers the first message, so "Try again" cannot post twice. */
export async function sendChat(api: Api, target: ChatTarget, body: string, clientRef: string): Promise<SendResult> {
  try {
    const request = { body, clientRef };
    const { data, error, response } =
      target.kind === 'WorkPack'
        ? await api.POST('/api/v1/workpacks/{workpackNumber}/chat/messages', {
            params: { path: { workpackNumber: target.workpackNumber } },
            body: request,
          })
        : await api.POST('/api/v1/chat/direct/{username}/messages', {
            params: { path: { username: target.peer } },
            body: request,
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

/** GET /api/v1/chat/threads: the user's conversations, newest first, with the unread count of each. Throws when the call fails, so the list shows its error state. */
export async function getChatThreads(api: Api): Promise<ChatThreadSummary[]> {
  const { data } = await api.GET('/api/v1/chat/threads');
  if (!Array.isArray(data)) {
    throw new Error('The conversations could not be loaded');
  }
  return data;
}
