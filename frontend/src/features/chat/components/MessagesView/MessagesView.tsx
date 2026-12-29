import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/common/Button';
import { QueryStatus } from '@/components/common/StateView';
import type { Api } from '@/services/apiClient';
import type { ChatThreadSummary } from '@/types/api';
import { showInstantDate } from '@/utils/dates';
import { PERSONAS } from '@/utils/personas';
import { useChatPeople } from '../../hooks/useChatPeople';
import { useChatThreads } from '../../hooks/useChatThreads';
import type { ChatTarget } from '../../services/chatService';
import { ChatThread } from '../ChatThread';
import { initialsOf } from '../../initials';

const nameOf = (username: string) => PERSONAS[username]?.name ?? username;
const titleOf = (target: ChatTarget) => (target.kind === 'Direct' ? nameOf(target.peer) : `Work Pack ${target.workpackNumber}`);
const pathOf = (t: ChatThreadSummary) =>
  t.kind === 'Direct' ? `/messages/direct/${t.peer}` : `/messages/workpacks/${t.workpackNumber}`;

/**
 * The Messages page (BPA-147 checkpoint 5; built on the Build Lead's decision of 4 Dec 2026 without the Product Owner's approval; the prototype has no chat screen, so the layout is an ASSUMPTION): the user's
 * conversations on the left (a direct conversation by the person's name, a Work Pack thread by its number; the newest first; unread in bold with a count) and the open conversation beside them. The open one is
 * in the address (`/messages/direct/<user>` or `/messages/workpacks/<number>`). "New message" lists the people one may message. On a phone one of the two shows at a time. Nothing here is a rule of
 * access: the backend decides who may read what (ProjectScope, ADR 0005).
 */
export function MessagesView({ api }: { api: Api }) {
  const params = useParams();
  const navigate = useNavigate();
  const threads = useChatThreads(api);
  const people = useChatPeople(api);
  const [picking, setPicking] = useState(false);
  const target: ChatTarget | null = params.peer
    ? { kind: 'Direct', peer: params.peer }
    : params.workpackNumber
      ? { kind: 'WorkPack', workpackNumber: params.workpackNumber }
      : null;
  const selected = target
    ? target.kind === 'Direct'
      ? `/messages/direct/${target.peer}`
      : `/messages/workpacks/${target.workpackNumber}`
    : null;
  const rows = threads.data ?? [];

  return (
    <div className={target ? 'messages messages--thread' : 'messages'}>
      <aside className="messages__list" aria-label="Messages list">
        <div className="messages__bar">
          <Button className="button--primary" onClick={() => setPicking((p) => !p)}>
            New message
          </Button>
        </div>
        {picking ? (
          (people.data ?? []).length > 0 ? (
            <ul className="messages__people" aria-label="Start a conversation with">
              {(people.data ?? []).map((username) => (
                <li key={username}>
                  <button
                    type="button"
                    className="messages__person"
                    onClick={() => {
                      setPicking(false);
                      navigate(`/messages/direct/${username}`);
                    }}
                  >
                    {nameOf(username)}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="messages__empty">No one to message</p>
          )
        ) : null}
        <QueryStatus query={threads} cards={2} />
        {threads.data && !threads.isError ? (
          rows.length === 0 ? (
            <p className="messages__empty">No conversations yet</p>
          ) : (
            <ul className="messages__rows" aria-label="Conversations">
              {rows.map((t) => (
                <li key={t.id} className={t.unreadCount > 0 ? 'messages__row messages__row--unread' : 'messages__row'}>
                  <Link to={pathOf(t)} className="messages__link" aria-current={pathOf(t) === selected ? 'page' : undefined}>
                    <span className="avatar" aria-hidden="true">
                      {initialsOf(t.kind === 'Direct' ? nameOf(t.peer ?? '') : 'Work Pack')}
                    </span>
                    <span className="messages__title">
                      {t.kind === 'Direct' ? nameOf(t.peer ?? '') : `Work Pack ${t.workpackNumber}`}
                    </span>
                    <span className="messages__when">{showInstantDate(t.lastMessageAt)}</span>
                    <span className="messages__preview">{t.lastMessagePreview}</span>
                    {t.unreadCount > 0 ? (
                      <span className="messages__badge" aria-label={`${t.unreadCount} unread`}>
                        {t.unreadCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </aside>
      <section className="messages__pane" aria-label="Conversation">
        {target ? (
          <>
            <div className="messages__head">
              <Link to="/messages" className="messages__back">
                Messages
              </Link>
              <span className="avatar avatar--lg" aria-hidden="true">
                {initialsOf(target.kind === 'Direct' ? nameOf(target.peer) : 'Work Pack')}
              </span>
              <h2 className="messages__heading">{titleOf(target)}</h2>
              {target.kind === 'WorkPack' ? <Link to={`/workpacks/${target.workpackNumber}`}>Open Work Pack</Link> : null}
            </div>
            <ChatThread key={selected} api={api} target={target} />
          </>
        ) : (
          <p className="messages__empty">Select a conversation</p>
        )}
      </section>
    </div>
  );
}
