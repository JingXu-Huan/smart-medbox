package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.internal.domain.PasswordAccount;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** All methods participate in the caller's authentication transaction. */
public interface AuthenticationStore {
  Optional<PasswordAccount> lockPasswordAccount(String username);

  void recordPasswordFailure(UUID userId, int attempts, Instant lockedUntil, Instant now);

  void resetPasswordFailures(UUID userId, Instant now);

  void createSession(UUID sessionId, UserAccount user, String digest, Instant now, Instant expiresAt);

  Optional<AuthenticatedActor> authenticateSession(String digest, Instant now);

  void revokeSession(String digest, Instant now);
}
