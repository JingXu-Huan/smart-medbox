package io.github.jingxuhuan.medbox.identity.internal.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import io.github.jingxuhuan.medbox.identity.internal.domain.PasswordAccount;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PasswordLoginStrategyTest {
  private static final Instant NOW = Instant.parse("2026-12-02T04:00:00Z");
  private final AuthenticationStore store = mock(AuthenticationStore.class);
  private final PasswordVerifier passwords = mock(PasswordVerifier.class);
  private final UserAccount user = new UserAccount(UUID.randomUUID(), "Synthetic", "ACTIVE", 1);
  private final PasswordLoginStrategy strategy = new PasswordLoginStrategy(store, passwords,
      Clock.fixed(NOW, ZoneOffset.UTC));

  @Test
  void normalizesUsernameButPreservesPasswordAndResetsFailures() {
    when(store.lockPasswordAccount("demo.user")).thenReturn(Optional.of(account(3, null)));
    when(passwords.matches(" password ", "encoded")).thenReturn(true);

    assertEquals(Optional.of(user), strategy.authenticate(new PasswordLoginCommand(" Demo.User ", " password ")));
    verify(store).resetPasswordFailures(user.id(), NOW);
    verify(store, never()).recordPasswordFailure(any(), anyInt(), any(), any());
  }

  @Test
  void fifthFailureLocksAccountForFifteenMinutes() {
    when(store.lockPasswordAccount("demo.user")).thenReturn(Optional.of(account(4, null)));

    assertTrue(strategy.authenticate(new PasswordLoginCommand("demo.user", "wrong")).isEmpty());
    verify(store).recordPasswordFailure(user.id(), 5, NOW.plus(Duration.ofMinutes(15)), NOW);
  }

  @Test
  void lockedAccountRejectsEvenCorrectPasswordWithoutExtendingLock() {
    when(store.lockPasswordAccount("demo.user"))
        .thenReturn(Optional.of(account(5, NOW.plusSeconds(60))));
    when(passwords.matches("correct", "encoded")).thenReturn(true);

    assertTrue(strategy.authenticate(new PasswordLoginCommand("demo.user", "correct")).isEmpty());
    verify(store, never()).recordPasswordFailure(any(), anyInt(), any(), any());
    verify(store, never()).resetPasswordFailures(any(), any());
  }

  @Test
  void firstFailureAtLockExpiryStartsNewWindow() {
    when(store.lockPasswordAccount("demo.user")).thenReturn(Optional.of(account(5, NOW)));

    assertTrue(strategy.authenticate(new PasswordLoginCommand("demo.user", "wrong")).isEmpty());
    verify(store).recordPasswordFailure(user.id(), 1, null, NOW);
  }

  @Test
  void absentAccountPerformsDummyVerification() {
    when(store.lockPasswordAccount("unknown")).thenReturn(Optional.empty());

    assertTrue(strategy.authenticate(new PasswordLoginCommand("unknown", "wrong")).isEmpty());
    verify(passwords).matches("wrong", null);
    verify(store, never()).createSession(any(), any(), any(), any(), any());
  }

  @Test
  void inactiveAccountDoesNotIssueIdentityOrChangeFailureState() {
    var disabled = new UserAccount(user.id(), "Synthetic", "DISABLED", 2);
    when(store.lockPasswordAccount("demo.user"))
        .thenReturn(Optional.of(new PasswordAccount(disabled, "encoded", 0, null)));
    when(passwords.matches("correct", "encoded")).thenReturn(true);

    assertTrue(strategy.authenticate(new PasswordLoginCommand("demo.user", "correct")).isEmpty());
    verify(store, never()).resetPasswordFailures(any(), any());
  }

  @Test
  void rejectsPasswordsExceedingBcryptUtf8ByteLimit() {
    assertThrows(AuthenticationException.class,
        () -> strategy.authenticate(new PasswordLoginCommand("demo.user", "药".repeat(25))));
    verifyNoInteractions(store, passwords);
  }

  private PasswordAccount account(int failures, Instant lockedUntil) {
    return new PasswordAccount(user, "encoded", failures, lockedUntil);
  }
}
