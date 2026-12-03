package io.github.jingxuhuan.medbox.identity.external;

public interface AccountAuthentication {
  LoginSession login(LoginCommand command);

  /** Issues a login session and loads IDN-R16/17 display context in one atomic transaction. */
  AuthenticatedLogin loginWithContext(LoginCommand command);

  AuthenticatedActor authenticate(String token);

  void logout(String token);
}
