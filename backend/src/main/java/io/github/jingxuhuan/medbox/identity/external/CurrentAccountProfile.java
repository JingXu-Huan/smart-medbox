package io.github.jingxuhuan.medbox.identity.external;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Response DTO for GET /api/v1/auth/me (IDN-R16/17); never contains session tokens. */
public record CurrentAccountProfile(
    UUID actorId,
    UUID sessionId,
    String displayName,
    List<RoleSummary> roles,
    List<String> permissions,
    List<AuthorizedPatientSummary> patients) {
  public CurrentAccountProfile {
    Objects.requireNonNull(actorId, "actorId");
    Objects.requireNonNull(sessionId, "sessionId");
    Objects.requireNonNull(displayName, "displayName");
    roles = List.copyOf(Objects.requireNonNull(roles, "roles"));
    permissions = List.copyOf(Objects.requireNonNull(permissions, "permissions"));
    patients = List.copyOf(Objects.requireNonNull(patients, "patients"));
  }
}
