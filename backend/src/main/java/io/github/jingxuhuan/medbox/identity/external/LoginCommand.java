package io.github.jingxuhuan.medbox.identity.external;

/** A login method supplies its own explicit command and credential validation strategy. */
public interface LoginCommand {
  String method();
}
