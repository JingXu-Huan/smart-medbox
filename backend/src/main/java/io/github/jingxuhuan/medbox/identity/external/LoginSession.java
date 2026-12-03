package io.github.jingxuhuan.medbox.identity.external;

import java.time.Instant;
import java.util.UUID;

/** The raw token is returned once, to the trusted login caller only. Never log this result. */
public record LoginSession(String accessToken, String tokenType, Instant expiresAt, UUID actorId) {
  @Override
  public String toString() {
    return "LoginSession[accessToken=REDACTED, expiresAt=" + expiresAt + "]";
  }
}
