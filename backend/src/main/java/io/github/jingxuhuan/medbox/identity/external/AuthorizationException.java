package io.github.jingxuhuan.medbox.identity.external;

import java.util.Objects;

/** Stable authorization rejection thrown when RBAC or patient-object checks fail. */
public final class AuthorizationException extends RuntimeException {
  public enum Code {
    ACCOUNT_INACTIVE,
    FORBIDDEN
  }

  private final Code code;

  public AuthorizationException(Code code) {
    super(Objects.requireNonNull(code, "code").name());
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
