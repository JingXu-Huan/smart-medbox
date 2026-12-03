package io.github.jingxuhuan.medbox.inventory.external;

import java.util.List;
import java.util.UUID;

/** Unknown quantities must remain null; a missing reading does not prove an empty slot. */
public interface ManagementInventory {
  Inventory slots(UUID actorId, UUID patientId);
  record Slot(int slot, String name, String remain, String max, String unit, String dataStatus) {}
  record Inventory(List<Slot> slots, String dataStatus, String reason) {
    public Inventory { slots = List.copyOf(slots); }
  }
}
