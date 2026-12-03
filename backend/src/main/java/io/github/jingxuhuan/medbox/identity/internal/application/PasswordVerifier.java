package io.github.jingxuhuan.medbox.identity.internal.application;

public interface PasswordVerifier {
  /** Null/unsupported encodings must still perform dummy work and return false. */
  boolean matches(String password, String encoded);
}
