package com.lcs.star.bpa.api;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.lcs.star.bpa.api.generated.ChatApi;
import com.lcs.star.bpa.api.generated.model.ChatMessage;
import com.lcs.star.bpa.api.generated.model.ChatMessagePage;
import com.lcs.star.bpa.api.generated.model.ChatPerson;
import com.lcs.star.bpa.api.generated.model.ChatThreadSummary;
import com.lcs.star.bpa.api.generated.model.MarkChatReadRequest;
import com.lcs.star.bpa.api.generated.model.SendChatMessageRequest;
import com.lcs.star.bpa.chat.ChatRefusal;
import com.lcs.star.bpa.chat.ChatService;
import com.lcs.star.bpa.persistence.ChatRepository.Message;
import com.lcs.star.bpa.persistence.ChatRepository.Sent;
import com.lcs.star.bpa.scope.ProjectNotAssignedException;
import jakarta.validation.ConstraintViolationException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

/**
 * Chat between portal users (BPA-147 checkpoint 1; contract tag {@code chat}): Work Pack threads and direct messages over REST. Built on the decision of the Build Lead (4 Dec 2026) without the
 * Product Owner's approval; every limit and text is an ASSUMPTION of the plan. The rules are {@link ChatService}'s; this class maps them to the contract and the contract's problem+json texts.
 * A user whose only group is {@code leadership} never reaches it: LeadershipScopeFilter answers 403 first (ADR 0005), and a request with no session is 401.
 */
@RestController
public class ChatController implements ChatApi {

    private static final String PAGING = "afterSeq must be 0 or more and limit 1 to 100";

    private final ChatService chat;

    public ChatController(ChatService chat) {
        this.chat = chat;
    }

    private static String user() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }

    @Override
    public ResponseEntity<ChatMessagePage> getWorkPackChat(String workpackNumber, Long afterSeq, Integer limit) {
        return ResponseEntity.ok(page(chat.workPackMessages(user(), workpackNumber, afterSeq, limit)));
    }

    @Override
    public ResponseEntity<ChatMessage> sendWorkPackChatMessage(String workpackNumber, SendChatMessageRequest request) {
        return sent(chat.sendToWorkPack(user(), workpackNumber, request.getBody(), request.getClientRef()));
    }

    @Override
    public ResponseEntity<List<ChatPerson>> listChatPeople() {
        return ResponseEntity.ok(chat.people(user()).stream().map(ChatPerson::new).toList());
    }

    @Override
    public ResponseEntity<ChatMessagePage> getDirectChat(String username, Long afterSeq, Integer limit) {
        return ResponseEntity.ok(page(chat.directMessages(user(), username, afterSeq, limit)));
    }

    @Override
    public ResponseEntity<ChatMessage> sendDirectChatMessage(String username, SendChatMessageRequest request) {
        return sent(chat.sendDirect(user(), username, request.getBody(), request.getClientRef()));
    }

    @Override
    public ResponseEntity<List<ChatThreadSummary>> listChatThreads() {
        return ResponseEntity.ok(chat.threads(user()).stream().map(t -> {
            ChatThreadSummary summary = new ChatThreadSummary(t.id(), ChatThreadSummary.KindEnum.fromValue(t.kind()), OffsetDateTime.ofInstant(t.lastMessageAt(), ZoneOffset.UTC),
                    t.lastMessagePreview(), t.unreadCount());
            return summary.workpackNumber(t.workpackNumber()).peer(t.peer());
        }).toList());
    }

    @Override
    public ResponseEntity<Void> markChatThreadRead(UUID threadId, MarkChatReadRequest request) {
        chat.markRead(user(), threadId, request.getUpToSeq());
        return ResponseEntity.noContent().build();
    }

    // --- mapping ----------------------------------------------------------------------------------------------------------

    private static ResponseEntity<ChatMessage> sent(Sent sent) {
        return ResponseEntity.status(sent.created() ? HttpStatus.CREATED : HttpStatus.OK).body(message(sent.message()));
    }

    private static ChatMessage message(Message m) {
        return new ChatMessage(m.id(), m.threadId(), m.seq(), m.sender(), m.body(), OffsetDateTime.ofInstant(m.sentAt(), ZoneOffset.UTC));
    }

    private static ChatMessagePage page(ChatService.Page page) {
        ChatMessagePage result = new ChatMessagePage(page.messages().stream().map(ChatController::message).toList(), page.hasMore());
        return page.threadId() == null ? result : result.threadId(page.threadId());
    }

    // --- refusals (RFC 9457, application/problem+json) ----------------------------------------------------------------------

    @ExceptionHandler(ChatRefusal.class)
    ResponseEntity<ProblemDetail> refused(ChatRefusal e) {
        return problem(e.status(), e.getMessage());
    }

    /** BPA-77's rule for a Work Pack thread: a project the user has no user_project row for is 403 "Project PRJ-142 is not assigned to you" (ASSUMPTION for the text). */
    @ExceptionHandler(ProjectNotAssignedException.class)
    ResponseEntity<ProblemDetail> notAssigned(ProjectNotAssignedException e) {
        return problem(HttpStatus.FORBIDDEN, e.getMessage());
    }

    /** A paging parameter or the number outside the contract's limits (the generated constraints): 400 with the text of the parameter. */
    @ExceptionHandler({ConstraintViolationException.class, HandlerMethodValidationException.class})
    ResponseEntity<ProblemDetail> invalidParameter(Exception e) {
        boolean paging = (e instanceof HandlerMethodValidationException h && h.getParameterValidationResults().stream()
                .anyMatch(r -> List.of("afterSeq", "limit").contains(r.getMethodParameter().getParameterName())))
                || (e instanceof ConstraintViolationException c && c.getConstraintViolations().stream()
                        .anyMatch(v -> v.getPropertyPath().toString().endsWith("afterSeq") || v.getPropertyPath().toString().endsWith("limit")));
        return problem(HttpStatus.BAD_REQUEST, paging ? PAGING : "Workpack number must match WP-######");
    }

    /** A body with no {@code body} (or a read marker with no {@code upToSeq}): "Message is required" ("upToSeq must be 0 or more"). */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> bodyInvalid(MethodArgumentNotValidException e) {
        return problem(HttpStatus.BAD_REQUEST, "markChatReadRequest".equals(e.getBindingResult().getObjectName()) ? "upToSeq must be 0 or more" : "Message is required");
    }

    /** An unreadable body: a {@code clientRef} that is not a UUID has its own text; anything else is a missing message. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadable(HttpMessageNotReadableException e) {
        String field = e.getCause() instanceof JsonMappingException mapping ? mapping.getPath().stream().map(JsonMappingException.Reference::getFieldName).filter(java.util.Objects::nonNull).findFirst().orElse("") : "";
        return problem(HttpStatus.BAD_REQUEST, "clientRef".equals(field) ? "Client reference must be a UUID" : "upToSeq".equals(field) ? "upToSeq must be 0 or more" : "Message is required");
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
