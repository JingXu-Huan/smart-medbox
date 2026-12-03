package io.github.jingxuhuan.medbox.identity.external;

import java.util.Objects;

/** Read-only summary of an active, enabled functional role assigned to an account. */
public record RoleSummary(String code, String displayName) {
  public RoleSummary {
    Objects.requireNonNull(code, "code");
    Objects.requireNonNull(displayName, "displayName");
  }
}
