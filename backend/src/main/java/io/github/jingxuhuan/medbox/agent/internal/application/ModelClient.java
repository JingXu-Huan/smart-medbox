package io.github.jingxuhuan.medbox.agent.internal.application;

import java.time.Duration;
import java.util.List;

public interface ModelClient {
  Turn complete(List<Message> history, Duration remaining);

  String model();

  record ToolCall(String id, String name, String arguments) {}

  record Turn(String content, List<ToolCall> toolCalls, String reasoningContent) {
    public Turn {
      toolCalls = List.copyOf(toolCalls);
    }
  }

  record Message(String role, String content, List<ToolCall> toolCalls,
      String toolCallId, String reasoningContent) {
    public Message {
      toolCalls = List.copyOf(toolCalls);
    }

    public static Message text(String role, String text) {
      return new Message(role, text, List.of(), null, null);
    }

    public static Message assistant(Turn turn) {
      return new Message("assistant", turn.content(), turn.toolCalls(), null, turn.reasoningContent());
    }

    public static Message tool(String id, String feedback) {
      return new Message("tool", feedback, List.of(), id, null);
    }
  }
}
