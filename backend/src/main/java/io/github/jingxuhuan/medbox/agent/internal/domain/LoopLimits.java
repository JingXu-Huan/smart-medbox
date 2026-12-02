package io.github.jingxuhuan.medbox.agent.internal.domain;

import java.time.Duration;

public record LoopLimits(
    int maxTurns, int maxSourceChars, int maxToolCallsPerTurn, Duration runTimeout) {
  public LoopLimits {
    if (maxTurns < 1 || maxTurns > 10 || maxSourceChars < 1 || maxSourceChars > 64000
        || maxToolCallsPerTurn < 1 || maxToolCallsPerTurn > 8
        || runTimeout == null || runTimeout.isNegative() || runTimeout.isZero()
        || runTimeout.compareTo(Duration.ofMinutes(5)) > 0) {
      throw new IllegalArgumentException("Invalid agent execution limits");
    }
  }
}
