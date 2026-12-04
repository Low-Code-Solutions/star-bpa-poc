package com.lcs.star.bpa.api;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Test helper (BPA-147 checkpoint 2): reads a text/event-stream response on its own thread and queues what arrives: each event as name, id and data, each comment line (the heartbeat) as a
 * comment, and the end of the stream. {@link #next} waits for the next event of a name; {@link #nothing} proves that none arrives in a time.
 */
public final class SseReader implements AutoCloseable {

    public record Event(String name, String id, String data) {
    }

    private final InputStream in;
    private final BlockingQueue<Object> queue = new LinkedBlockingQueue<>();
    private final List<String> comments = new ArrayList<>();
    private volatile boolean ended;

    public SseReader(InputStream in) {
        this.in = in;
        Thread reader = new Thread(this::read, "sse-reader");
        reader.setDaemon(true);
        reader.start();
    }

    private void read() {
        try (BufferedReader lines = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String name = null;
            String id = null;
            StringBuilder data = new StringBuilder();
            String line;
            while ((line = lines.readLine()) != null) {
                if (line.startsWith(":")) {
                    synchronized (comments) {
                        comments.add(line);
                    }
                } else if (line.isEmpty()) {
                    if (name != null || data.length() > 0) {
                        queue.add(new Event(name, id, data.toString()));
                    }
                    name = null;
                    id = null;
                    data.setLength(0);
                } else if (line.startsWith("event:")) {
                    name = line.substring(6).strip();
                } else if (line.startsWith("id:")) {
                    id = line.substring(3).strip();
                } else if (line.startsWith("data:")) {
                    data.append(line.substring(5).strip());
                }
            }
        } catch (IOException e) {
            // a closed stream ends the reading, as it does for a browser
        } finally {
            ended = true;
            queue.add(END);
        }
    }

    private static final Object END = new Object();

    /** The next event with this name within {@code millis}, or null; events of other names are skipped. */
    public Event next(String name, long millis) {
        long until = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(millis);
        while (true) {
            long left = until - System.nanoTime();
            if (left <= 0) {
                return null;
            }
            try {
                Object item = queue.poll(left, TimeUnit.NANOSECONDS);
                if (item == null) {
                    return null;
                }
                if (item == END) {
                    queue.add(END);
                    return null;
                }
                if (item instanceof Event event && name.equals(event.name())) {
                    return event;
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
    }

    /** True when no event of this name arrives within {@code millis}. */
    public boolean nothing(String name, long millis) {
        return next(name, millis) == null;
    }

    public int comments() {
        synchronized (comments) {
            return comments.size();
        }
    }

    /** True when the stream has ended (the server closed it). */
    public boolean ended() {
        return ended;
    }

    public boolean endsWithin(long millis) {
        long until = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(millis);
        while (!ended && System.nanoTime() < until) {
            try {
                Thread.sleep(25);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return ended;
            }
        }
        return ended;
    }

    @Override
    public void close() {
        try {
            in.close();
        } catch (IOException e) {
            // already closed
        }
    }
}
