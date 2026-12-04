import type { Api } from '@/services/apiClient';
import type { Bell } from '@/types/api';

/**
 * GET /api/v1/me/bell (BPA-147): the session user's new tasks and unread messages with the newest ten items. null when the call failed or answered something that is not a bell, so the panel says
 * so instead of showing nothing.
 */
export async function getBell(api: Api): Promise<Bell | null> {
  try {
    const { data } = await api.GET('/api/v1/me/bell');
    return data && typeof data.total === 'number' && Array.isArray(data.items) ? data : null;
  } catch {
    return null;
  }
}

/** POST /api/v1/me/bell/tasks-seen: the new tasks are seen (opening My tasks, "Mark all as read"). Best effort: a failure leaves the bell as it was. */
export async function markTasksSeen(api: Api): Promise<void> {
  try {
    await api.POST('/api/v1/me/bell/tasks-seen');
  } catch {
    // the next read of the bell shows what is still new
  }
}

/** The biggest integer a browser holds exactly; the server clamps a read marker to the thread's last message (BPA-147), so this reads a thread to its end. */
const END = Number.MAX_SAFE_INTEGER;

/** "Mark all as read": the tasks are seen and every thread with something unread is read to its end (the list is the user's threads, not only the ten the bell shows). Best effort. */
export async function markAllRead(api: Api): Promise<void> {
  await markTasksSeen(api);
  try {
    const { data } = await api.GET('/api/v1/chat/threads');
    const unread = Array.isArray(data) ? data.filter((t) => t.unreadCount > 0) : [];
    await Promise.all(
      unread.map((t) =>
        api.POST('/api/v1/chat/threads/{threadId}/read', { params: { path: { threadId: t.id } }, body: { upToSeq: END } }),
      ),
    );
  } catch {
    // what could not be marked stays on the bell
  }
}
