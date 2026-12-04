import { useQuery } from '@tanstack/react-query';
import type { Api } from '@/services/apiClient';
import { getChatPeople } from '../services/chatService';

/** The people one may tag or message (['chat', 'people']); the list does not change during a session. */
export function useChatPeople(api: Api) {
  return useQuery({ queryKey: ['chat', 'people'], queryFn: () => getChatPeople(api), staleTime: 5 * 60 * 1000 });
}
