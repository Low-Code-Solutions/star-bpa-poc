import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStream } from '@/features/live';
import type { Api } from '@/services/apiClient';
import { getChatThreads } from '../services/chatService';

/**
 * The user's conversations (['chat', 'threads']) for the Messages page (BPA-147 checkpoint 5). Every `chat-message` of the stream and a reconnect read the list again, so a new message moves its
 * conversation up with its preview and unread count without a reload.
 */
export function useChatThreads(api: Api) {
  const queryClient = useQueryClient();
  const { subscribe } = useStream();
  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'chat-message' || event.type === 'reconnected') {
          void queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] });
        }
      }),
    [subscribe, queryClient],
  );
  return useQuery({ queryKey: ['chat', 'threads'], queryFn: () => getChatThreads(api) });
}
