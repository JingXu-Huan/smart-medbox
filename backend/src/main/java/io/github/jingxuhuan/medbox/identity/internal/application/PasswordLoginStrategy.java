package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import io.github.jingxuhuan.medbox.identity.external.LoginCommand;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!local")
class PasswordLoginStrategy implements LoginStrategy {
  private final AuthenticationStore store;
  private final PasswordVerifier passwords;
  private final Clock clock;

  PasswordLoginStrategy(AuthenticationStore store, PasswordVerifier passwords, Clock clock) {
    this.store = store;
    this.passwords = passwords;
    this.clock = clock;
  }

  @Override
  public String method() {
    return "PASSWORD";
  }

  @Override
  public Optional<UserAccount> authenticate(LoginCommand command) {
    if (!(command instanceof PasswordLoginCommand password)
        || password.username() == null || password.username().length() > 320
        || password.password() == null || password.password().isEmpty()
        || password.password().length() > 72
        || password.password().getBytes(StandardCharsets.UTF_8).length > 72) {
      throw new AuthenticationException(Code.INVALID_INPUT);
    }
    String username = password.username().trim().toLowerCase(Locale.ROOT);
    if (!username.matches("[a-z0-9][a-z0-9._-]{2,63}")) {
      passwords.matches(password.password(), null);
      return Optional.empty();
    }
    var found = store.lockPasswordAccount(username);
    boolean matches = passwords.matches(password.password(),
        found.map(account -> account.passwordHash()).orElse(null));
    // Read the clock after waiting for the row lock and after the expensive hash comparison.
    Instant now = clock.instant();
    if (found.isEmpty()) return Optional.empty();
    var account = found.get();
    if (!account.user().active() || account.lockedAt(now)) return Optional.empty();
    if (!matches) {
      store.recordPasswordFailure(account.user().id(), account.nextFailedAttempts(),
          account.lockAfterFailure(now), now);
      return Optional.empty();
    }
    store.resetPasswordFailures(account.user().id(), now);
    return Optional.of(account.user());
  }
}
