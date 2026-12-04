import { useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/common/Button';
import { QueryStatus } from '@/components/common/StateView';
import type { Api } from '@/services/apiClient';
import { PERSONAS } from '@/utils/personas';
import { showInstantDate } from '@/utils/dates';
import { useAuth } from '@/context/AuthContext';
import { useWorkPackChat } from '../../hooks/useWorkPackChat';
import { sendWorkPackChat } from '../../services/chatService';

const LIMIT = 2000;
const nameOf = (username: string) => PERSONAS[username]?.name ?? username;
const characters = (text: string) => Array.from(text).length;

/**
 * The Chat tab of a Work Pack (BPA-147 checkpoint 4; built on the Build Lead's decision of 4 Dec 2026 without the Product Owner's approval; the prototype has no chat screen, so the layout and texts are ASSUMPTIONs).
 * Messages are shown as plain text, oldest first (React text nodes, `white-space: pre-wrap`, no links, no markdown). Enter sends, Shift+Enter adds a line; Send is off for a blank text and over 2000 characters. A failed send keeps the text
 * and says so; "Try again" sends the same `clientRef`, so a message the server did store is not posted twice.
 */
export function WorkPackChat({ api, workpackNumber }: { api: Api; workpackNumber: string }) {
  const { me } = useAuth();
  const { query, add } = useWorkPackChat(api, workpackNumber);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const clientRef = useRef<string>(crypto.randomUUID());

  const count = characters(text);
  const canSend = !sending && text.trim().length > 0 && count <= LIMIT;

  const send = async () => {
    if (!canSend && !failure) {
      return;
    }
    setSending(true);
    setFailure(null);
    const result = await sendWorkPackChat(api, workpackNumber, text, clientRef.current);
    setSending(false);
    if (result.ok) {
      add(result.message);
      setText('');
      clientRef.current = crypto.randomUUID();
    } else {
      setFailure(result.text);
    }
  };

  const edit = (value: string) => {
    if (failure) {
      clientRef.current = crypto.randomUUID(); // a changed text is a new message, not a retry
      setFailure(null);
    }
    setText(value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) {
        void send();
      }
    }
  };

  const messages = query.data?.messages ?? [];

  return (
    <section className="chat" aria-label="Chat">
      <QueryStatus query={query} cards={1} />
      {query.data && !query.isError ? (
        messages.length === 0 ? (
          <p className="chat__empty">No messages yet</p>
        ) : (
          <ul className="chat__list" aria-label="Messages">
            {messages.map((m) => (
              <li key={m.seq} className={m.sender === me?.username ? 'chat__msg chat__msg--mine' : 'chat__msg'}>
                <div className="chat__meta">
                  <strong className="chat__sender">{nameOf(m.sender)}</strong>
                  <span className="chat__when">{showInstantDate(m.sentAt)}</span>
                </div>
                <p className="chat__body">{m.body}</p>
              </li>
            ))}
          </ul>
        )
      ) : null}
      <div className="chat__composer">
        <label className="visually-hidden" htmlFor="chat-message">
          Message
        </label>
        <textarea
          id="chat-message"
          className="chat__input"
          rows={3}
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Write a message"
        />
        <div className="chat__foot">
          <span className={count > LIMIT ? 'chat__count chat__count--over' : 'chat__count'}>{`${count} / ${LIMIT}`}</span>
          {failure ? (
            <span role="alert" className="chat__failure">
              {failure}
              <button type="button" className="chat__retry" onClick={() => void send()}>
                Try again
              </button>
            </span>
          ) : null}
          <Button className="button--primary chat__send" disabled={!canSend} onClick={() => void send()}>
            Send
          </Button>
        </div>
      </div>
    </section>
  );
}
