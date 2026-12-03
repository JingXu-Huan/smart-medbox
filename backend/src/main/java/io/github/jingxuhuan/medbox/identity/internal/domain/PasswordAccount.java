package io.github.jingxuhuan.medbox.identity.internal.domain;

import java.time.Duration;
import java.time.Instant;

public record PasswordAccount(
    UserAccount user, String passwordHash, int failedAttempts, Instant lockedUntil) {
  public boolean lockedAt(Instant now) {
    return lockedUntil != null && lockedUntil.isAfter(now);
  }

  public int nextFailedAttempts() {
    // A previous lock has elapsed before this method is used; start a new attempt window.
    return lockedUntil != null ? 1 : Math.min(failedAttempts, 4) + 1;
  }

  public Instant lockAfterFailure(Instant now) {
    return nextFailedAttempts() >= 5 ? now.plus(Duration.ofMinutes(15)) : null;
  }

  @Override
  public String toString() {
    return "PasswordAccount[passwordHash=REDACTED]";
  }
}
