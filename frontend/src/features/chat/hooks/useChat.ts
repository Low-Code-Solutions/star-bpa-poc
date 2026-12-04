import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStream } from '@/features/live';
import type { Api } from '@/services/apiClient';
import type { ChatMessage } from '@/types/api';
import { getChat, markThreadRead, type ChatTarget } from '../services/chatService';

type Thread = { threadId?: string; messages: ChatMessage[] };

/** The messages joined by `seq`: a message already held is not added twice (a live event, a reconnect and a send can all bring the same one). */
function merge(held: Thread | undefined, more: Thread): Thread {
  const messages = [...(held?.messages ?? [])];
  for (const m of more.messages) {
    if (!messages.some((h) => h.seq === m.seq)) {
      messages.push(m);
    }
  }
  messages.sort((a, b) => a.seq - b.seq);
  return { threadId: more.threadId ?? held?.threadId, messages };
}

/**
 * One conversation while its view is open (BPA-147 checkpoints 4 and 5; a Work Pack's thread or the direct thread with one user): the thread read once, then kept up to date by the live stream. A `chat-message` of this Work Pack with a seq the tab does not hold
 * reads only what follows the last message held; `reconnected` does the same, since nothing is replayed after a break. Opening the tab, and every new message while it is open, moves the user's read marker up to
 * the last message (the sender's own message too: the server never counts it as unread). `add` puts a message just sent into the list.
 */
export function useChat(api: Api, target: ChatTarget) {
  const id = target.kind === 'WorkPack' ? target.workpackNumber : target.peer;
  const key = ['chat', target.kind, id];
  const queryClient = useQueryClient();
  const { subscribe } = useStream();
  const query = useQuery({ queryKey: key, queryFn: () => getChat(api, target) });
  const held = useRef<Thread | undefined>(undefined);
  held.current = query.data;

  const catchUp = useCallback(async () => {
    const last = held.current?.messages.at(-1)?.seq ?? 0;
    try {
      const more = await getChat(api, target, last);
      queryClient.setQueryData<Thread>(key, (old) => merge(old, more));
      void queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] });
    } catch {
      // the next event or a reconnect reads again
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id, queryClient]);

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'reconnected') {
          void catchUp();
        } else if (event.type === 'chat-message') {
          const d = event.data as { kind?: string; workpackNumber?: string; peer?: string; seq?: number } | null;
          const mine = target.kind === 'WorkPack' ? d?.workpackNumber === id : d?.kind === 'Direct' && d.peer === id;
          if (mine && (d?.seq ?? 0) > (held.current?.messages.at(-1)?.seq ?? 0)) {
            void catchUp();
          }
        }
      }),
    [subscribe, id, target.kind, catchUp],
  );

  const threadId = query.data?.threadId;
  const lastSeq = query.data?.messages.at(-1)?.seq ?? 0;
  const marked = useRef(0);
  useEffect(() => {
    if (threadId && lastSeq > marked.current) {
      marked.current = lastSeq;
      void markThreadRead(api, threadId, lastSeq).then(() => {
        void queryClient.invalidateQueries({ queryKey: ['bell'] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] });
      });
    }
  }, [api, threadId, lastSeq, queryClient]);

  const add = useCallback(
    (message: ChatMessage) => {
      queryClient.setQueryData<Thread>(key, (old) => merge(old, { threadId: message.threadId, messages: [message] }));
      void queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] }); // the first message makes the conversation, a later one changes its preview
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, id],
  );

  return { query, add };
}
