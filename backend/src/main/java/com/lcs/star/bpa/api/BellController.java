package com.lcs.star.bpa.api;

import com.lcs.star.bpa.adapter.CamundaTaskClient.EngineUnavailableException;
import com.lcs.star.bpa.api.generated.BellApi;
import com.lcs.star.bpa.api.generated.model.Bell;
import com.lcs.star.bpa.api.generated.model.BellItem;
import com.lcs.star.bpa.live.BellService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.RestController;

/**
 * The notification bell (BPA-147 checkpoint 2; contract tag {@code bell}): the session user's counts and newest items, and "tasks seen". The input is the session only, so no parameter selects another
 * user. A leadership-only user is 403 by LeadershipScopeFilter, no session is 401. If the engine cannot be read the answer is 503 (the same text as the task list).
 */
@RestController
public class BellController implements BellApi {

    private static final Logger LOG = LoggerFactory.getLogger(BellController.class);

    private final BellService bell;

    public BellController(BellService bell) {
        this.bell = bell;
    }

    @Override
    public ResponseEntity<Bell> getMyBell() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        try {
            BellService.Bell result = bell.bell(auth.getName(), auth.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList());
            List<BellItem> items = result.items().stream().map(BellController::item).toList();
            return ResponseEntity.ok(new Bell(result.tasks(), result.messages(), result.tasks() + result.messages(), items));
        } catch (EngineUnavailableException e) {
            LOG.warn("Bell not read: {}", e.getMessage());
            throw new ErrorResponseException(HttpStatus.SERVICE_UNAVAILABLE,
                    ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE, "The process engine is not available right now; try again later"), null);
        }
    }

    @Override
    public ResponseEntity<Void> markBellTasksSeen() {
        bell.markTasksSeen(SecurityContextHolder.getContext().getAuthentication().getName());
        return ResponseEntity.noContent().build();
    }

    private static BellItem item(BellService.Item i) {
        BellItem item = new BellItem(BellItem.KindEnum.fromValue(i.kind()), i.title(), OffsetDateTime.ofInstant(i.at(), ZoneOffset.UTC));
        return item.text(i.text()).key(i.key()).threadId(i.threadId() == null ? null : java.util.UUID.fromString(i.threadId())).workpackNumber(i.workpackNumber()).peer(i.peer());
    }
}
