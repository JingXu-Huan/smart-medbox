package io.github.jingxuhuan.medbox.device.external;

import java.util.UUID;

public interface DeviceManagement {
  Reminders reminders(UUID actorId, UUID patientId);
  Reminders saveReminders(UUID actorId, UUID patientId, ReminderChange change);
  record ReminderChange(Long expectedRevision, Boolean lightReminder, Boolean soundReminder) {}
  record Reminders(long revision, boolean lightReminder, boolean soundReminder, String deliveryStatus) {}
}
