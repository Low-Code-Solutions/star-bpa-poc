package com.lcs.star.bpa.chat;

import com.lcs.star.bpa.live.ChatMessageSent;
import com.lcs.star.bpa.persistence.AppUserRepository;
import com.lcs.star.bpa.persistence.ChatRepository;
import com.lcs.star.bpa.persistence.ChatRepository.ChatThread;
import com.lcs.star.bpa.persistence.ChatRepository.Message;
import com.lcs.star.bpa.persistence.ChatRepository.Sent;
import com.lcs.star.bpa.persistence.ChatRepository.Summary;
import com.lcs.star.bpa.persistence.WorkPackDetailRepository;
import com.lcs.star.bpa.scope.ProjectScope;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Chat between portal users (BPA-147 checkpoint 1; data model section 14). Built on the decision of the Build Lead (4 Dec 2026) without the Product Owner's approval; every limit and text is an
 * ASSUMPTION of the plan. The order of the checks on a send is: who and what (the Work Pack is known: 404; the project is the user's: 403, ProjectScope, BPA-77; a direct peer exists: 404, and is
 * not the user: 400), then the text (400), then the rate limit (429), then the write. A Work Pack thread is created by its first message; reading creates nothing. The text is plain: stored
 * verbatim and never interpreted as HTML (the portal shows it as text).
 */
@Service
public class ChatService {

    static final int MAX_CHARACTERS = 2000;
    static final int PREVIEW_CHARACTERS = 100;
    /** A user that may not use chat (ADR 0005), so it cannot be messaged or tagged. ASSUMPTION: a persona's username is its group (09 S22, personas.yaml), so this is the leadership persona's username. */
    static final String LEADERSHIP = "leadership";
    private static final Pattern NUMBER = Pattern.compile("^WP-[0-9]{6}$");

    /** One page of a thread: the thread (absent until the first message), the messages oldest first, and whether more follow. */
    public record Page(UUID threadId, List<Message> messages, boolean hasMore) {
    }

    /** A thread of the caller with its last message start and unread count. */
    public record ThreadView(UUID id, String kind, String workpackNumber, String peer, java.time.Instant lastMessageAt, String lastMessagePreview, int unreadCount) {
    }

    private final ChatRepository chat;
    private final ProjectScope scope;
    private final WorkPackDetailRepository workpacks;
    private final AppUserRepository users;
    private final ChatRateLimiter limiter;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    public ChatService(ChatRepository chat, ProjectScope scope, WorkPackDetailRepository workpacks, AppUserRepository users, ChatRateLimiter limiter, Clock clock,
            ApplicationEventPublisher events) {
        this.chat = chat;
        this.scope = scope;
        this.workpacks = workpacks;
        this.users = users;
        this.limiter = limiter;
        this.clock = clock;
        this.events = events;
    }

    // --- Work Pack threads ------------------------------------------------------------------------------------------------

    @Transactional
    public Sent sendToWorkPack(String user, String workpackNumber, String body, UUID clientRef) {
        WorkPackDetailRepository.Header header = readable(user, workpackNumber);
        String text = checked(body);
        if (!limiter.tryAcquire(user)) {
            throw new ChatRefusal(HttpStatus.TOO_MANY_REQUESTS, "Too many messages; wait a moment");
        }
        UUID thread = chat.ensureWorkPackThread(header.id(), user, clock.instant());
        return announce(chat.send(thread, user, text, clientRef, clock.instant()));
    }

    @Transactional(readOnly = true)
    public Page workPackMessages(String user, String workpackNumber, long afterSeq, int limit) {
        WorkPackDetailRepository.Header header = readable(user, workpackNumber);
        return page(chat.workPackThread(header.id()).map(ChatThread::id).orElse(null), afterSeq, limit);
    }

    // --- direct threads ---------------------------------------------------------------------------------------------------

    @Transactional
    public Sent sendDirect(String user, String peer, String body, UUID clientRef) {
        peer(user, peer);
        String text = checked(body);
        if (!limiter.tryAcquire(user)) {
            throw new ChatRefusal(HttpStatus.TOO_MANY_REQUESTS, "Too many messages; wait a moment");
        }
        UUID thread = chat.ensureDirectThread(smaller(user, peer), larger(user, peer), user, clock.instant());
        return announce(chat.send(thread, user, text, clientRef, clock.instant()));
    }

    @Transactional(readOnly = true)
    public Page directMessages(String user, String peer, long afterSeq, int limit) {
        peer(user, peer);
        return page(chat.directThread(smaller(user, peer), larger(user, peer)).map(ChatThread::id).orElse(null), afterSeq, limit);
    }

    /** Every portal user except the caller and the leadership persona, in byte order (ASSUMPTION, plan question Q1: every authenticated user may be messaged; leadership may not use chat, CP5). */
    @Transactional(readOnly = true)
    public List<String> people(String user) {
        return users.all().stream().map(AppUserRepository.AppUser::username).filter(name -> !name.equals(user) && !LEADERSHIP.equals(name)).toList();
    }

    // --- threads and read markers -----------------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<ThreadView> threads(String user) {
        return chat.threadsOf(user, scope.projectsOf(user)).stream()
                .map(s -> new ThreadView(s.id(), s.kind(), s.workpackNumber(), s.peer(), s.lastMessageAt(), preview(s.lastBody()), s.unread()))
                .toList();
    }

    /**
     * The caller's marker moves up to {@code upToSeq}, clamped to the thread's last seq, and never down. A direct thread of two other users, or an id that does not exist, is 404 "Thread not found"
     * (the answer does not say which); a Work Pack thread of a project the caller has no row for is 403 (ProjectScope).
     */
    @Transactional
    public void markRead(String user, UUID threadId, long upToSeq) {
        ChatThread thread = chat.thread(threadId).orElseThrow(() -> new ChatRefusal(HttpStatus.NOT_FOUND, "Thread not found"));
        if ("Direct".equals(thread.kind())) {
            if (!user.equals(thread.userA()) && !user.equals(thread.userB())) {
                throw new ChatRefusal(HttpStatus.NOT_FOUND, "Thread not found");
            }
        } else {
            scope.require(user, thread.projectRef());
        }
        chat.markRead(threadId, user, Math.min(upToSeq, chat.lastSeq(threadId)), clock.instant());
    }

    /** A message that was stored (not a replay of an earlier send) is announced to the open streams after the transaction commits (BPA-147 checkpoint 2). */
    private Sent announce(Sent sent) {
        if (sent.created()) {
            events.publishEvent(new ChatMessageSent(chat.thread(sent.message().threadId()).orElseThrow(), sent.message()));
        }
        return sent;
    }

    // --- rules ------------------------------------------------------------------------------------------------------------

    /** The Work Pack of this number, known (404) and one of the user's projects (403). */
    private WorkPackDetailRepository.Header readable(String user, String workpackNumber) {
        if (workpackNumber == null || !NUMBER.matcher(workpackNumber).matches()) {
            throw new ChatRefusal(HttpStatus.BAD_REQUEST, "Workpack number must match WP-######");
        }
        WorkPackDetailRepository.Header header = workpacks.header(workpackNumber).orElseThrow(() -> new ChatRefusal(HttpStatus.NOT_FOUND, "Work Pack not found"));
        scope.require(user, header.projectRef());
        return header;
    }

    /** The peer of a direct thread: not the user (400) and a portal user (404). */
    private void peer(String user, String peer) {
        if (user.equals(peer)) {
            throw new ChatRefusal(HttpStatus.BAD_REQUEST, "You cannot message yourself");
        }
        if (peer == null || LEADERSHIP.equals(peer) || !users.exists(peer)) {
            throw new ChatRefusal(HttpStatus.NOT_FOUND, "User not found");
        }
    }

    /** The text as sent, if it is a message: something other than blanks (400 "Message is required"), at most 2000 characters (code points), no control character except tab, line feed and carriage return. */
    static String checked(String body) {
        if (body == null || body.isBlank()) {
            throw new ChatRefusal(HttpStatus.BAD_REQUEST, "Message is required");
        }
        if (body.codePointCount(0, body.length()) > MAX_CHARACTERS) {
            throw new ChatRefusal(HttpStatus.BAD_REQUEST, "Message can have at most " + MAX_CHARACTERS + " characters");
        }
        if (body.codePoints().anyMatch(cp -> Character.isISOControl(cp) && cp != '\n' && cp != '\r' && cp != '\t')) {
            throw new ChatRefusal(HttpStatus.BAD_REQUEST, "Message contains characters that are not allowed");
        }
        return body;
    }

    private Page page(UUID threadId, long afterSeq, int limit) {
        if (threadId == null) {
            return new Page(null, List.of(), false);
        }
        List<Message> found = chat.messages(threadId, afterSeq, limit + 1);
        boolean more = found.size() > limit;
        return new Page(threadId, more ? found.subList(0, limit) : found, more);
    }

    /** The start of a message for a list: its first 100 characters, every run of line breaks and blanks as one space (ASSUMPTION). */
    static String preview(String body) {
        String flat = body.replaceAll("\\s+", " ").strip();
        return flat.codePointCount(0, flat.length()) <= PREVIEW_CHARACTERS ? flat : flat.substring(0, flat.offsetByCodePoints(0, PREVIEW_CHARACTERS));
    }

    /** The two users of a direct thread in byte order ({@code user_a} is the smaller), so A to B and B to A are one thread. */
    private static String smaller(String a, String b) {
        return a.compareTo(b) < 0 ? a : b;
    }

    private static String larger(String a, String b) {
        return a.compareTo(b) < 0 ? b : a;
    }
}
