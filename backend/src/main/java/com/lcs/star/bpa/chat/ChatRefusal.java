package com.lcs.star.bpa.chat;

import org.springframework.http.HttpStatus;

/** A chat request the service refuses: the status and the text the API answers (RFC 9457 detail). Every text is an ASSUMPTION of the BPA-147 plan (no story states one). */
public class ChatRefusal extends RuntimeException {

    private final HttpStatus status;

    public ChatRefusal(HttpStatus status, String detail) {
        super(detail);
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }
}
