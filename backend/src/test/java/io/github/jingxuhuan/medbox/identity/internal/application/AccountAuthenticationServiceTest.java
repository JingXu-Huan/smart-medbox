package io.github.jingxuhuan.medbox.identity.internal.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import io.github.jingxuhuan.medbox.identity.external.LoginCommand;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class AccountAuthenticationServiceTest {
  private static final Instant NOW = Instant.parse("2026-12-02T04:00:00Z");
  private final AuthenticationStore store = mock(AuthenticationStore.class);
  private final SessionTokens tokens = mock(SessionTokens.class);
  private final LoginStrategy strategy = mock(LoginStrategy.class);
  private final RecordingTransactions manager = new RecordingTransactions();
  private final UserAccount user = new UserAccount(UUID.randomUUID(), "Synthetic", "ACTIVE", 3);

  @Test
  void additionalStrategyReusesCommonSessionIssuance() {
    when(strategy.method()).thenReturn("FUTURE_METHOD");
    LoginCommand command = () -> "FUTURE_METHOD";
    when(strategy.authenticate(command)).thenReturn(Optional.of(user));
    when(tokens.issue()).thenReturn("a".repeat(43));
    when(tokens.digest("a".repeat(43))).thenReturn("b".repeat(64));

    var result = service().login(command);

    assertEquals(user.id(), result.actorId());
    assertEquals(NOW.plus(Duration.ofHours(12)), result.expiresAt());
    assertEquals("Bearer", result.tokenType());
    verify(store).createSession(any(UUID.class), eq(user), eq("b".repeat(64)), eq(NOW), eq(result.expiresAt()));
    assertEquals(1, manager.commits);
    assertFalse(result.toString().contains(result.accessToken()));
  }

  @Test
  void rejectionCommitsFailureStateBeforeThrowingAuthenticationError() {
    when(strategy.method()).thenReturn("PASSWORD");
    var command = new PasswordLoginCommand("synthetic", "wrong");
    when(strategy.authenticate(command)).thenAnswer(invocation -> {
      store.recordPasswordFailure(user.id(), 5, NOW.plusSeconds(900), NOW);
      return Optional.empty();
    });

    var error = assertThrows(AuthenticationException.class, () -> service().login(command));

    assertEquals(Code.INVALID_CREDENTIALS, error.code());
    assertEquals(1, manager.commits);
    assertEquals(0, manager.rollbacks);
    verify(store).recordPasswordFailure(user.id(), 5, NOW.plusSeconds(900), NOW);
    verifyNoInteractions(tokens);
  }

  @Test
  void persistenceFailureRollsBackAndDoesNotReturnToken() {
    when(strategy.method()).thenReturn("PASSWORD");
    var command = new PasswordLoginCommand("synthetic", "correct");
    when(strategy.authenticate(command)).thenReturn(Optional.of(user));
    when(tokens.issue()).thenReturn("a".repeat(43));
    doThrow(new IllegalStateException("synthetic storage failure"))
        .when(store).createSession(any(), any(), any(), any(), any());

    assertThrows(IllegalStateException.class, () -> service().login(command));
    assertEquals(0, manager.commits);
    assertEquals(1, manager.rollbacks);
  }

  @Test
  void duplicateMethodsFailRegistrationAndUnknownMethodIsExplicitlyRejected() {
    when(strategy.method()).thenReturn("PASSWORD");
    assertThrows(IllegalStateException.class,
        () -> new LoginStrategyRegistry(List.of(strategy, strategy)));
    var error = assertThrows(AuthenticationException.class,
        () -> service().login(() -> "UNREGISTERED"));
    assertEquals(Code.UNSUPPORTED_LOGIN_METHOD, error.code());
    assertEquals(0, manager.commits);
  }

  @Test
  void malformedTokenNeverReachesStorage() {
    when(strategy.method()).thenReturn("PASSWORD");
    var error = assertThrows(AuthenticationException.class, () -> service().authenticate("bad-token"));
    assertEquals(Code.INVALID_SESSION, error.code());
    verifyNoInteractions(store, tokens);
  }

  private AccountAuthenticationService service() {
    return new AccountAuthenticationService(new LoginStrategyRegistry(List.of(strategy)), store,
        tokens, Clock.fixed(NOW, ZoneOffset.UTC), new TransactionTemplate(manager));
  }

  private static final class RecordingTransactions extends AbstractPlatformTransactionManager {
    int commits;
    int rollbacks;

    @Override
    protected Object doGetTransaction() {
      return new Object();
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {}

    @Override
    protected void doCommit(DefaultTransactionStatus status) {
      commits++;
    }

    @Override
    protected void doRollback(DefaultTransactionStatus status) {
      rollbacks++;
    }
  }
}
