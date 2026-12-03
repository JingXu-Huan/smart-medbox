package io.github.jingxuhuan.medbox.identity.internal.application;

public interface SessionTokens {
  String issue();

  String digest(String token);
}
