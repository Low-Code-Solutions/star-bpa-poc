import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/common/Button';
import { QueryStatus } from '@/components/common/StateView';
import type { Api } from '@/services/apiClient';
import { PERSONAS } from '@/utils/personas';
import { showInstantDate } from '@/utils/dates';
import { useAuth } from '@/context/AuthContext';
import { useChatPeople } from '../../hooks/useChatPeople';
import { matching, mentionAt, splitMentions } from '../../mentions';
import { useChat } from '../../hooks/useChat';
import { initialsOf } from '../../initials';
import { sendChat, type ChatTarget } from '../../services/chatService';

const LIMIT = 2000;
const nameOf = (username: string) => PERSONAS[username]?.name ?? username;
const ALL_NAMES = Object.values(PERSONAS).map((p) => p.name);
const characters = (text: string) => Array.from(text).length;

/**
 * One conversation: the Chat tab of a Work Pack (checkpoint 4) or a direct thread on the Messages page (checkpoint 5) (BPA-147; built on the Build Lead's decision of 4 Dec 2026 without the Product Owner's approval; the prototype has no chat screen, so the layout and texts are ASSUMPTIONs).
 * Messages are shown as plain text, oldest first (React text nodes, `white-space: pre-wrap`, no links, no markdown). Enter sends, Shift+Enter adds a line; Send is off for a blank text and over 2000 characters. A failed send keeps the text
 * and says so; "Try again" sends the same `clientRef`, so a message the server did store is not posted twice.
 */
export function ChatThread({ api, target }: { api: Api; target: ChatTarget }) {
  const { me } = useAuth();
  const { query, add } = useChat(api, target);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const clientRef = useRef<string>(crypto.randomUUID());
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [marked, setMarked] = useState(0);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const people = useChatPeople(api);
  const names = (people.data ?? []).map(nameOf);
  const token = mentionAt(text, caret);
  const options = token && token.start !== dismissed ? matching(names, token.query) : [];
  const listOpen = options.length > 0;
  const active = Math.min(marked, Math.max(options.length - 1, 0));

  useEffect(() => {
    if (pendingCaret.current !== null && field.current) {
      field.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
      pendingCaret.current = null;
    }
  }, [text]);

  const count = characters(text);
  const canSend = !sending && text.trim().length > 0 && count <= LIMIT;

  const send = async () => {
    if (!canSend && !failure) {
      return;
    }
    setSending(true);
    setFailure(null);
    const result = await sendChat(api, target, text, clientRef.current);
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

  /** The person picked replaces the `@` and what was typed after it with `@Name ` and the caret goes after it. */
  const pick = (name: string) => {
    if (!token) {
      return;
    }
    const insert = `@${name} `;
    pendingCaret.current = token.start + insert.length;
    edit(text.slice(0, token.start) + insert + text.slice(caret));
    setCaret(token.start + insert.length);
    setMarked(0);
    setDismissed(token.start); // the name is complete: the list closes until a new @ is typed
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (listOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setMarked((active + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pick(options[active]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissed(token?.start ?? null);
        return;
      }
    }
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
                <span className="avatar" aria-hidden="true">
                  {initialsOf(nameOf(m.sender))}
                </span>
                <div className="chat__bubble">
                  <div className="chat__meta">
                    <strong className="chat__sender">{nameOf(m.sender)}</strong>
                    <span className="chat__when">{showInstantDate(m.sentAt)}</span>
                  </div>
                  <p className="chat__body">
                    {splitMentions(m.body, ALL_NAMES).map((part, i) =>
                      part.mention ? (
                        <span key={i} className="chat__mention">
                          {part.text}
                        </span>
                      ) : (
                        <Fragment key={i}>{part.text}</Fragment>
                      ),
                    )}
                  </p>
                </div>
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
          ref={field}
          onChange={(e) => {
            edit(e.target.value);
            setCaret(e.target.selectionStart);
            setMarked(0);
          }}
          onKeyDown={onKeyDown}
          onKeyUp={(e) => setCaret(e.currentTarget.selectionStart)}
          onClick={(e) => setCaret(e.currentTarget.selectionStart)}
          aria-controls="chat-people"
          aria-autocomplete="list"
          placeholder="Write a message"
        />
        {listOpen ? (
          <ul id="chat-people" role="listbox" aria-label="People" className="chat__people">
            {options.map((name, i) => (
              <li
                key={name}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'chat__person chat__person--active' : 'chat__person'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(name)}
              >
                {name}
              </li>
            ))}
          </ul>
        ) : null}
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
