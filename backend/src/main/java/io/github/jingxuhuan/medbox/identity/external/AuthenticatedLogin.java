package io.github.jingxuhuan.medbox.identity.external;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Login response with IDN-R16/17 context; the sole response allowed to carry raw user tokens. */
public record AuthenticatedLogin(
    String accessToken,
    String tokenType,
    Instant expiresAt,
    UUID actorId,
    String displayName,
    List<RoleSummary> roles,
    List<String> permissions,
    List<AuthorizedPatientSummary> patients) {
  public AuthenticatedLogin {
    Objects.requireNonNull(accessToken, "accessToken");
    Objects.requireNonNull(tokenType, "tokenType");
    Objects.requireNonNull(expiresAt, "expiresAt");
    Objects.requireNonNull(actorId, "actorId");
    Objects.requireNonNull(displayName, "displayName");
    roles = List.copyOf(Objects.requireNonNull(roles, "roles"));
    permissions = List.copyOf(Objects.requireNonNull(permissions, "permissions"));
    patients = List.copyOf(Objects.requireNonNull(patients, "patients"));
  }

  public LoginSession toLoginSession() {
    return new LoginSession(accessToken, tokenType, expiresAt, actorId);
  }

  @Override
  public String toString() {
    return "AuthenticatedLogin[accessToken=REDACTED, actorId="
        + actorId
        + ", expiresAt="
        + expiresAt
        + "]";
  }
}
