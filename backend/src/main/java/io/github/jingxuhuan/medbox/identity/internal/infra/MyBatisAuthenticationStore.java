package io.github.jingxuhuan.medbox.identity.internal.infra;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.internal.application.AuthenticationStore;
import io.github.jingxuhuan.medbox.identity.internal.domain.PasswordAccount;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AuthSessionMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AuthSessionPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserLoginIdentifierMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserLoginIdentifierPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserPasswordCredentialMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserPasswordCredentialPo;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class MyBatisAuthenticationStore implements AuthenticationStore {
  private final AppUserMapper appUserMapper;
  private final UserLoginIdentifierMapper identifierMapper;
  private final UserPasswordCredentialMapper credentialMapper;
  private final AuthSessionMapper sessionMapper;

  MyBatisAuthenticationStore(
      AppUserMapper appUserMapper,
      UserLoginIdentifierMapper identifierMapper,
      UserPasswordCredentialMapper credentialMapper,
      AuthSessionMapper sessionMapper) {
    this.appUserMapper = appUserMapper;
    this.identifierMapper = identifierMapper;
    this.credentialMapper = credentialMapper;
    this.sessionMapper = sessionMapper;
  }

  @Override
  public Optional<PasswordAccount> lockPasswordAccount(String username) {
    UserLoginIdentifierPo identifier =
        identifierMapper.selectOne(
            new LambdaQueryWrapper<UserLoginIdentifierPo>()
                .select(UserLoginIdentifierPo::getUserId)
                .eq(UserLoginIdentifierPo::getKind, "USERNAME")
                .eq(UserLoginIdentifierPo::getNormalizedValue, username));
    if (identifier == null || identifier.getUserId() == null) {
      return Optional.empty();
    }
    UUID userId = identifier.getUserId();
    // All credential/security writers must acquire this user lock first (ADR-011).
    AppUserPo userPo = appUserMapper.lockById(userId);
    if (userPo == null) {
      return Optional.empty();
    }
    UserPasswordCredentialPo credential =
        credentialMapper.lockByUserIdAndUsername(userId, username);
    if (credential == null) {
      return Optional.empty();
    }
    UserAccount account =
        new UserAccount(
            userPo.getId(), userPo.getDisplayName(), userPo.getStatus(), userPo.getAuthVersion());
    return Optional.of(
        new PasswordAccount(
            account,
            credential.getPasswordHash(),
            credential.getFailedLoginAttempts(),
            credential.getLockedUntil()));
  }

  @Override
  public void recordPasswordFailure(UUID userId, int attempts, Instant lockedUntil, Instant now) {
    credentialMapper.update(
        null,
        new LambdaUpdateWrapper<UserPasswordCredentialPo>()
            .eq(UserPasswordCredentialPo::getUserId, userId)
            .set(UserPasswordCredentialPo::getFailedLoginAttempts, attempts)
            .set(UserPasswordCredentialPo::getLockedUntil, lockedUntil)
            .set(UserPasswordCredentialPo::getUpdatedAt, now));
  }

  @Override
  public void resetPasswordFailures(UUID userId, Instant now) {
    credentialMapper.update(
        null,
        new LambdaUpdateWrapper<UserPasswordCredentialPo>()
            .eq(UserPasswordCredentialPo::getUserId, userId)
            .set(UserPasswordCredentialPo::getFailedLoginAttempts, 0)
            .set(UserPasswordCredentialPo::getLockedUntil, null)
            .set(UserPasswordCredentialPo::getUpdatedAt, now));
    appUserMapper.update(
        null,
        new LambdaUpdateWrapper<AppUserPo>()
            .eq(AppUserPo::getId, userId)
            .set(AppUserPo::getLastLoginAt, now)
            .set(AppUserPo::getUpdatedAt, now));
  }

  @Override
  public void createSession(
      UUID sessionId, UserAccount user, String digest, Instant now, Instant expiresAt) {
    var session = new AuthSessionPo();
    session.setId(sessionId);
    session.setUserId(user.id());
    session.setTokenDigest(digest);
    session.setAuthVersion(user.authVersion());
    session.setCreatedAt(now);
    session.setLastSeenAt(now);
    session.setExpiresAt(expiresAt);
    sessionMapper.insert(session);
  }

  @Override
  public Optional<AuthenticatedActor> authenticateSession(String digest, Instant now) {
    AuthSessionMapper.AuthenticatedSessionRow row = sessionMapper.authenticateAndTouch(digest, now);
    if (row == null) {
      return Optional.empty();
    }
    return Optional.of(
        new AuthenticatedActor(row.getActorId(), row.getSessionId(), row.getDisplayName()));
  }

  @Override
  public void revokeSession(String digest, Instant now) {
    sessionMapper.revokeByDigest(digest, now);
  }
}
