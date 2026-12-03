package io.github.jingxuhuan.medbox.identity.external;

public final class AuthenticationException extends RuntimeException {
  public enum Code {
    INVALID_INPUT,
    UNSUPPORTED_LOGIN_METHOD,
    INVALID_CREDENTIALS,
    INVALID_SESSION
  }

  private final Code code;

  public AuthenticationException(Code code) {
    super(code.name());
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
