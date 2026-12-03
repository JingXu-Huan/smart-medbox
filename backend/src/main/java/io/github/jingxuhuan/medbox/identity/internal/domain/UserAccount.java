package io.github.jingxuhuan.medbox.identity.internal.domain;

import java.util.UUID;

public record UserAccount(UUID id, String displayName, String status, long authVersion) {
  public boolean active() {
    return "ACTIVE".equals(status);
  }
}
