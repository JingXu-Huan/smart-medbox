package io.github.jingxuhuan.medbox.identity.external;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Display snapshot of an account's current roles, permissions, and selectable patients (IDN-R16/17).
 * Never serves as an authorization proof for subsequent write/read commands.
 */
public record AccountContext(
    UUID actorId,
    String displayName,
    List<RoleSummary> roles,
    List<String> permissions,
    List<AuthorizedPatientSummary> patients) {
  public AccountContext {
    Objects.requireNonNull(actorId, "actorId");
    Objects.requireNonNull(displayName, "displayName");
    roles = List.copyOf(Objects.requireNonNull(roles, "roles"));
    permissions = List.copyOf(Objects.requireNonNull(permissions, "permissions"));
    patients = List.copyOf(Objects.requireNonNull(patients, "patients"));
  }
}
