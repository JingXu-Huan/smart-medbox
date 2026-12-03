package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import io.github.jingxuhuan.medbox.identity.external.AccountContext;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedLogin;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import io.github.jingxuhuan.medbox.identity.external.LoginCommand;
import io.github.jingxuhuan.medbox.identity.external.LoginSession;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Profile("!local")
class AccountAuthenticationService implements AccountAuthentication {
  private final LoginStrategyRegistry strategies;
  private final AuthenticationStore store;
  private final ObjectAuthorizationService authorization;
  private final SessionTokens tokens;
  private final Clock clock;
  private final TransactionTemplate transactions;

  @Autowired
  AccountAuthenticationService(
      LoginStrategyRegistry strategies,
      AuthenticationStore store,
      ObjectAuthorizationService authorization,
      SessionTokens tokens,
      Clock clock,
      @Qualifier("authenticationTransactions") TransactionTemplate transactions) {
    this.strategies = strategies;
    this.store = store;
    this.authorization = authorization;
    this.tokens = tokens;
    this.clock = clock;
    this.transactions = transactions;
  }

  /** Backward-compatible constructor for unit tests exercising core login/session issuance. */
  AccountAuthenticationService(
      LoginStrategyRegistry strategies,
      AuthenticationStore store,
      SessionTokens tokens,
      Clock clock,
      TransactionTemplate transactions) {
    this(strategies, store, null, tokens, clock, transactions);
  }

  @Override
  public LoginSession login(LoginCommand command) {
    return loginWithContext(command).toLoginSession();
  }

  @Override
  public AuthenticatedLogin loginWithContext(LoginCommand command) {
    if (command == null) throw new AuthenticationException(Code.INVALID_INPUT);
    LoginStrategy strategy = strategies.get(command.method());
    AuthenticatedLogin result = transactions.execute(status -> {
      var account = strategy.authenticate(command);
      if (account.isEmpty() || !account.get().active()) return null;
      var user = account.get();
      var now = clock.instant();
      var expiresAt = now.plus(Duration.ofHours(12));
      String token = tokens.issue();
      store.createSession(UUID.randomUUID(), user, tokens.digest(token), now, expiresAt);
      AccountContext context = authorization != null
          ? authorization.assembleContext(user.id(), user.displayName())
          : new AccountContext(user.id(), user.displayName(), List.of(), List.of(), List.of());
      return new AuthenticatedLogin(
          token,
          "Bearer",
          expiresAt,
          user.id(),
          context.displayName(),
          context.roles(),
          context.permissions(),
          context.patients());
    });
    // Failure counters must commit before an authentication exception is returned to the caller.
    if (result == null) throw new AuthenticationException(Code.INVALID_CREDENTIALS);
    return result;
  }

  @Override
  public AuthenticatedActor authenticate(String token) {
    validateToken(token);
    var actor = transactions.execute(status ->
        store.authenticateSession(tokens.digest(token), clock.instant()).orElse(null));
    if (actor == null) throw new AuthenticationException(Code.INVALID_SESSION);
    return actor;
  }

  @Override
  public void logout(String token) {
    validateToken(token);
    transactions.executeWithoutResult(status -> store.revokeSession(tokens.digest(token), clock.instant()));
  }

  private void validateToken(String token) {
    if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) {
      throw new AuthenticationException(Code.INVALID_SESSION);
    }
  }
}
