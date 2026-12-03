package io.github.jingxuhuan.medbox.identity.external;

public interface AccountAuthentication {
  LoginSession login(LoginCommand command);

  AuthenticatedActor authenticate(String token);

  void logout(String token);
}
