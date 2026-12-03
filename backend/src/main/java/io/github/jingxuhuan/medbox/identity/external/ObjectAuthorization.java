package io.github.jingxuhuan.medbox.identity.external;

import java.util.UUID;

/**
 * External contract for per-request functional permission and patient-object authorization
 * (IDN-R14/15/16/17).
 */
public interface ObjectAuthorization {
  /** Loads the current display context for an ACTIVE account; fails closed if inactive. */
  AccountContext loadAccountContext(UUID actorId);

  /**
   * Verifies that actorId is ACTIVE, holds permissionCode via an enabled active role,
   * and patientId is an ACTIVE self or ACTIVE guardianship target.
   */
  void requirePatientPermission(UUID actorId, UUID patientId, String permissionCode);
}
