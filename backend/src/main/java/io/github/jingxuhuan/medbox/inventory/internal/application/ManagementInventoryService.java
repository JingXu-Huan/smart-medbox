package io.github.jingxuhuan.medbox.inventory.internal.application;

import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import io.github.jingxuhuan.medbox.inventory.external.ManagementInventory;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

@Service
@Profile("!local")
class ManagementInventoryService implements ManagementInventory {
  private final ObjectAuthorization authorization;
  ManagementInventoryService(ObjectAuthorization authorization) { this.authorization = authorization; }
  @Override public Inventory slots(UUID actorId, UUID patientId) {
    authorization.requirePatientPermission(actorId, patientId, "device.read");
    return new Inventory(IntStream.rangeClosed(1, 6).mapToObj(slot ->
        new Slot(slot, null, null, null, null, "UNKNOWN")).toList(), "UNAVAILABLE", "INVENTORY_NOT_CONNECTED");
  }
}
