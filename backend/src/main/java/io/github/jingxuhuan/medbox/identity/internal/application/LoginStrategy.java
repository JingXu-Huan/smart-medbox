package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.LoginCommand;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.util.Optional;

/**
 * Validates credentials inside the common login transaction, without issuing sessions.
 * A successful strategy holds the app_user lock and returns its current account/version snapshot.
 */
public interface LoginStrategy {
  String method();

  Optional<UserAccount> authenticate(LoginCommand command);
}
