package com.lcs.star.bpa.live;

import com.lcs.star.bpa.persistence.ChatRepository.ChatThread;
import com.lcs.star.bpa.persistence.ChatRepository.Message;

/** A chat message was stored (BPA-147); published inside the sending transaction and delivered to the open streams AFTER it commits, so nobody is told about a message that was rolled back. */
public record ChatMessageSent(ChatThread thread, Message message) {
}
