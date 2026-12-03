package io.github.jingxuhuan.medbox.identity.external;

public record PasswordLoginCommand(String username, String password) implements LoginCommand {
  @Override
  public String method() {
    return "PASSWORD";
  }

  @Override
  public String toString() {
    return "PasswordLoginCommand[credentials=REDACTED]";
  }
}
