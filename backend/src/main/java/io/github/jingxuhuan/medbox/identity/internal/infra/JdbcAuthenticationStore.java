package io.github.jingxuhuan.medbox.identity.internal.infra;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.internal.application.AuthenticationStore;
import io.github.jingxuhuan.medbox.identity.internal.domain.PasswordAccount;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class JdbcAuthenticationStore implements AuthenticationStore {
  private final JdbcTemplate jdbc;

  JdbcAuthenticationStore(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public Optional<PasswordAccount> lockPasswordAccount(String username) {
    var ids = jdbc.query("""
        select user_id from user_login_identifier
        where kind = 'USERNAME' and normalized_value = ?
        """, (rs, row) -> rs.getObject("user_id", UUID.class), username);
    if (ids.isEmpty()) return Optional.empty();
    UUID id = ids.getFirst();
    // All credential/security writers must acquire this user lock first (ADR-011).
    var users = jdbc.query("""
        select id, display_name, status, auth_version from app_user where id = ? for update
        """, (rs, row) -> new UserAccount(rs.getObject("id", UUID.class),
        rs.getString("display_name"), rs.getString("status"), rs.getLong("auth_version")), id);
    if (users.isEmpty()) return Optional.empty();
    return jdbc.query("""
        select credential.password_hash, credential.failed_login_attempts, credential.locked_until
        from user_password_credential credential
        join user_login_identifier identifier on identifier.user_id = credential.user_id
        where credential.user_id = ? and identifier.kind = 'USERNAME'
          and identifier.normalized_value = ?
        for update of identifier, credential
        """, (rs, row) -> {
          Timestamp lockedUntil = rs.getTimestamp("locked_until");
          return new PasswordAccount(users.getFirst(), rs.getString("password_hash"),
              rs.getInt("failed_login_attempts"), lockedUntil == null ? null : lockedUntil.toInstant());
        }, id, username).stream().findFirst();
  }

  @Override
  public void recordPasswordFailure(UUID userId, int attempts, Instant lockedUntil, Instant now) {
    jdbc.update("""
        update user_password_credential
        set failed_login_attempts = ?, locked_until = ?, updated_at = ? where user_id = ?
        """, attempts, timestamp(lockedUntil), timestamp(now), userId);
  }

  @Override
  public void resetPasswordFailures(UUID userId, Instant now) {
    jdbc.update("""
        update user_password_credential
        set failed_login_attempts = 0, locked_until = null, updated_at = ? where user_id = ?
        """, timestamp(now), userId);
    jdbc.update("update app_user set last_login_at = ?, updated_at = ? where id = ?",
        timestamp(now), timestamp(now), userId);
  }

  @Override
  public void createSession(UUID sessionId, UserAccount user, String digest,
      Instant now, Instant expiresAt) {
    jdbc.update("""
        insert into auth_session
          (id, user_id, token_digest, auth_version, created_at, last_seen_at, expires_at)
        values (?, ?, ?, ?, ?, ?, ?)
        """, sessionId, user.id(), digest, user.authVersion(), timestamp(now), timestamp(now),
        timestamp(expiresAt));
  }

  @Override
  public Optional<AuthenticatedActor> authenticateSession(String digest, Instant now) {
    return jdbc.query("""
        update auth_session session
        set last_seen_at = greatest(session.last_seen_at, ?)
        from app_user account
        where session.token_digest = ? and account.id = session.user_id
          and account.status = 'ACTIVE' and account.auth_version = session.auth_version
          and session.revoked_at is null and session.created_at <= ? and session.expires_at > ?
        returning account.id as actor_id, session.id as session_id, account.display_name
        """, (rs, row) -> new AuthenticatedActor(rs.getObject("actor_id", UUID.class),
        rs.getObject("session_id", UUID.class), rs.getString("display_name")),
        timestamp(now), digest, timestamp(now), timestamp(now)).stream().findFirst();
  }

  @Override
  public void revokeSession(String digest, Instant now) {
    jdbc.update("""
        update auth_session set revoked_at = greatest(created_at, ?), revocation_reason = 'LOGOUT'
        where token_digest = ? and revoked_at is null
        """, timestamp(now), digest);
  }

  private static Timestamp timestamp(Instant instant) {
    return instant == null ? null : Timestamp.from(instant);
  }
}
