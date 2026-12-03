package io.github.jingxuhuan.medbox.identity.external;

import java.util.Objects;
import java.util.UUID;

/** Read-only summary of an ACTIVE patient the actor may select in the management UI. */
public record AuthorizedPatientSummary(UUID patientId, String displayName, String relationship) {
  public AuthorizedPatientSummary {
    Objects.requireNonNull(patientId, "patientId");
    Objects.requireNonNull(displayName, "displayName");
    Objects.requireNonNull(relationship, "relationship");
  }
}
