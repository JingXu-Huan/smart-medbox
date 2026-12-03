package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AuthorizedPatientSummary;
import io.github.jingxuhuan.medbox.identity.external.RoleSummary;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Port for reading current RBAC roles/permissions and ACTIVE self/guardianship scopes. */
public interface AccountAuthorizationStore {
  Optional<String> findActiveDisplayName(UUID actorId);

  List<RoleSummary> findActiveRoles(UUID actorId);

  List<String> findActivePermissions(UUID actorId);

  List<AuthorizedPatientSummary> findAuthorizedPatients(UUID actorId);

  boolean hasActivePermission(UUID actorId, String permissionCode);

  boolean canAccessPatient(UUID actorId, UUID patientId);
}
