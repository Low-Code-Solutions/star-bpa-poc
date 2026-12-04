package com.lcs.star.bpa.chat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * The chat rate limit (BPA-147; ASSUMPTION, plan question Q12): at most {@value #LIMIT} messages in any rolling minute per user. An in-memory sliding window over the injected clock
 * (S9), so a test can move time; a send that is refused is not counted. One backend instance holds the windows (POC: a restart empties them).
 */
@Component
public class ChatRateLimiter {

    static final int LIMIT = 30;
    static final Duration WINDOW = Duration.ofMinutes(1);

    private final Clock clock;
    private final ConcurrentHashMap<String, ArrayDeque<Instant>> sent = new ConcurrentHashMap<>();

    public ChatRateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** True and counted when the user may send now; false when {@value #LIMIT} sends are already within the last minute. A send exactly one minute old no longer counts. */
    public boolean tryAcquire(String username) {
        Instant now = clock.instant();
        ArrayDeque<Instant> window = sent.computeIfAbsent(username, u -> new ArrayDeque<>());
        synchronized (window) {
            Instant oldest = now.minus(WINDOW);
            while (!window.isEmpty() && !window.peekFirst().isAfter(oldest)) {
                window.pollFirst();
            }
            if (window.size() >= LIMIT) {
                return false;
            }
            window.addLast(now);
            return true;
        }
    }
}
