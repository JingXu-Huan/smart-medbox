package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AccountContext;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException.Code;
import io.github.jingxuhuan.medbox.identity.external.AuthorizedPatientSummary;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

@Service
@Profile("!local")
class ObjectAuthorizationService implements ObjectAuthorization {
  private final AccountAuthorizationStore store;

  ObjectAuthorizationService(AccountAuthorizationStore store) {
    this.store = store;
  }

  @Override
  public AccountContext loadAccountContext(UUID actorId) {
    if (actorId == null) throw new AuthorizationException(Code.ACCOUNT_INACTIVE);
    String displayName = store.findActiveDisplayName(actorId)
        .orElseThrow(() -> new AuthorizationException(Code.ACCOUNT_INACTIVE));
    return assembleContext(actorId, displayName);
  }

  AccountContext assembleContext(UUID actorId, String displayName) {
    var roles = store.findActiveRoles(actorId);
    var permissions = store.findActivePermissions(actorId);
    var rawPatients = store.findAuthorizedPatients(actorId);
    var deduped = deduplicateAndSortPatients(rawPatients);
    return new AccountContext(actorId, displayName, roles, permissions, deduped);
  }

  @Override
  public void requirePatientPermission(UUID actorId, UUID patientId, String permissionCode) {
    if (actorId == null || patientId == null || permissionCode == null || permissionCode.isBlank()) {
      throw new AuthorizationException(Code.FORBIDDEN);
    }
    if (store.findActiveDisplayName(actorId).isEmpty()) {
      throw new AuthorizationException(Code.ACCOUNT_INACTIVE);
    }
    if (!store.hasActivePermission(actorId, permissionCode)
        || !store.canAccessPatient(actorId, patientId)) {
      throw new AuthorizationException(Code.FORBIDDEN);
    }
  }

  private static List<AuthorizedPatientSummary> deduplicateAndSortPatients(
      List<AuthorizedPatientSummary> rawPatients) {
    var byId = new LinkedHashMap<UUID, AuthorizedPatientSummary>();
    for (var patient : rawPatients) {
      var existing = byId.get(patient.patientId());
      if (existing == null || "SELF".equals(patient.relationship())) {
        byId.put(patient.patientId(), patient);
      }
    }
    var sorted = new ArrayList<>(byId.values());
    sorted.sort(
        Comparator.comparing((AuthorizedPatientSummary p) -> !"SELF".equals(p.relationship()))
            .thenComparing(p -> p.patientId().toString()));
    return List.copyOf(sorted);
  }
}
