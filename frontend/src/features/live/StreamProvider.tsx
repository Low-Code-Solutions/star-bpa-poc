import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { fetchMe } from '@/features/auth/services/authService';
import type { Api } from '@/services/apiClient';

/** What the stream is doing: connecting the first time, open, or down and being reopened. */
export type StreamState = 'connecting' | 'open' | 'reconnecting';

/** One thing the stream tells: a chat message or a new task (data as the server sends it, parsed), or that the stream came back after a break (nothing was replayed, so read again). */
export type StreamEvent = { type: 'chat-message' | 'task-created'; data: unknown; id: string } | { type: 'reconnected' };

type Stream = { state: StreamState; subscribe: (listener: (event: StreamEvent) => void) => () => void };

const NONE: Stream = { state: 'open', subscribe: () => () => {} };
const StreamContext = createContext<Stream>(NONE);

/** The wait before the first retry and the longest wait, in ms (plan BPA-147: 1 s to 30 s); the test shortens them. */
let BACKOFF = { first: 1000, max: 30000 };
export function setStreamBackoff(first: number, max: number) {
  BACKOFF = { first, max };
}

/** The state of the user's live stream and a way to listen to it. Outside a provider the stream is "open" and silent. */
export function useStream(): Stream {
  return useContext(StreamContext);
}

/**
 * The one live stream of the portal (BPA-147 checkpoint 3): an `EventSource` on `/api/v1/me/stream` (the same origin, so the session cookie goes with it) while a user that has a bell is logged in. Every
 * `chat-message` and `task-created` refetches the bell (the server sends no counts: the bell is read again) and is passed to the listeners (the chat, checkpoints 4 and 5). When the stream breaks it is closed,
 * the panel says "Reconnecting…", and after a back-off (1 s, doubling, at most 30 s) the session is asked for first: a browser's EventSource does not retry after a non-200 answer, and an expired session
 * answers 401, which leads to the login (checkpoint 0 measured it). After a reconnect the bell is read again and the listeners hear `reconnected`: nothing is replayed. The server ends every stream after
 * 5 minutes, so this reconnect is normal and quiet. A browser with no EventSource has no live updates; the bell is still read on a focus.
 */
export function StreamProvider({ api, enabled, children }: { api: Api; enabled: boolean; children: ReactNode }) {
  const queryClient = useQueryClient();
  const { expire } = useAuth();
  const [state, setState] = useState<StreamState>('connecting');
  const listeners = useRef(new Set<(event: StreamEvent) => void>());
  const subscribe = useMemo(
    () => (listener: (event: StreamEvent) => void) => {
      listeners.current.add(listener);
      return () => {
        listeners.current.delete(listener);
      };
    },
    [],
  );

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') {
      return;
    }
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;
    const tell = (event: StreamEvent) => listeners.current.forEach((listener) => listener(event));

    const connect = () => {
      const es = new EventSource('/api/v1/me/stream');
      source = es;
      es.onopen = () => {
        const wasDown = attempt > 0;
        attempt = 0;
        setState('open');
        if (wasDown) {
          void queryClient.invalidateQueries({ queryKey: ['bell'] });
          tell({ type: 'reconnected' });
        }
      };
      for (const type of ['chat-message', 'task-created'] as const) {
        es.addEventListener(type, (message) => {
          const e = message as MessageEvent<string>;
          let data: unknown = null;
          try {
            data = JSON.parse(e.data);
          } catch {
            // an event we cannot read still tells the bell to read again
          }
          void queryClient.invalidateQueries({ queryKey: ['bell'] });
          tell({ type, data, id: e.lastEventId });
        });
      }
      es.onerror = () => {
        es.close();
        setState('reconnecting');
        attempt += 1;
        const wait = Math.min(BACKOFF.first * 2 ** (attempt - 1), BACKOFF.max);
        timer = setTimeout(async () => {
          if (stopped) {
            return;
          }
          let me: unknown;
          try {
            me = await fetchMe(api);
          } catch {
            me = undefined; // the network is down, not the session: try the stream again
          }
          if (stopped) {
            return;
          }
          if (me === null) {
            expire(); // a dead session: the login, and no new stream
            return;
          }
          connect();
        }, wait);
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      source?.close();
    };
  }, [api, enabled, expire, queryClient]);

  const value = useMemo(() => ({ state, subscribe }), [state, subscribe]);
  return <StreamContext.Provider value={value}>{children}</StreamContext.Provider>;
}
