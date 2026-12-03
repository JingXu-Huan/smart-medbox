package io.github.jingxuhuan.medbox.device.internal.application;

import io.github.jingxuhuan.medbox.device.external.DeviceManagement;
import io.github.jingxuhuan.medbox.device.external.DeviceManagementRejected;
import io.github.jingxuhuan.medbox.device.external.DevicePlanGateway;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Profile("!local")
class DeviceManagementService implements DeviceManagement, DevicePlanGateway {
  private static final Logger LOG = LoggerFactory.getLogger(DeviceManagementService.class);
  private final ObjectAuthorization authorization;
  private final DevicePairingStore pairing;
  private final DeviceManagementStore store;
  private final Clock clock;

  DeviceManagementService(ObjectAuthorization authorization, DevicePairingStore pairing,
      DeviceManagementStore store, Clock clock) {
    this.authorization = authorization; this.pairing = pairing; this.store = store; this.clock = clock;
  }

  @Override
  @Transactional(readOnly = true)
  public Reminders reminders(UUID actorId, UUID patientId) {
    authorization.requirePatientPermission(actorId, patientId, "device.read");
    return store.reminders(patientId).orElse(new Reminders(0, true, true, "NOT_CONFIGURED"));
  }

  @Override
  @Transactional
  public Reminders saveReminders(UUID actorId, UUID patientId, ReminderChange change) {
    authorization.requirePatientPermission(actorId, patientId, "device.manage");
    if (change == null || change.expectedRevision() == null || change.expectedRevision() < 0
        || change.lightReminder() == null || change.soundReminder() == null) {
      throw new DeviceManagementRejected("INVALID_REMINDERS");
    }
    if (!store.saveReminders(patientId, actorId, change.expectedRevision(),
        change.lightReminder(), change.soundReminder(), clock.instant())) {
      throw new DeviceManagementRejected("REVISION_CONFLICT");
    }
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        LOG.info("Reminder preferences committed actorId={} patientId={} revision={}",
            actorId, patientId, change.expectedRevision() + 1);
      }
    });
    return new Reminders(change.expectedRevision() + 1, change.lightReminder(),
        change.soundReminder(), "SAVED_NOT_APPLIED");
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public Binding lockBinding(UUID actorId, UUID patientId, String deviceId, Long expectedEpoch) {
    authorization.requirePatientPermission(actorId, patientId, "plan.manage");
    if (deviceId == null || !deviceId.matches("[A-Za-z0-9_-]{1,64}")
        || expectedEpoch == null || expectedEpoch <= 0) throw new DeviceManagementRejected("INVALID_BINDING");
    var device = pairing.lockDevice(deviceId).orElseThrow(() -> new DeviceManagementRejected("BINDING_CHANGED"));
    var history = pairing.findActiveBindingByPatient(patientId)
        .orElseThrow(() -> new DeviceManagementRejected("BINDING_CHANGED"));
    if (!device.active() || !patientId.equals(device.patientId())
        || device.bindingEpoch() != expectedEpoch || !history.deviceId().equals(deviceId)
        || history.bindingEpoch() != expectedEpoch) throw new DeviceManagementRejected("BINDING_CHANGED");
    return new Binding(deviceId, patientId, expectedEpoch);
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public void enqueue(Binding binding, UUID commandId, Instant now, Instant expiresAt, Command command) {
    if (binding == null || commandId == null || now == null || expiresAt == null
        || !expiresAt.isAfter(now) || command == null || command.bindingEpoch() != binding.bindingEpoch()
        || command.planVersion() <= 0 || command.validUntil().isBefore(expiresAt)) {
      throw new DeviceManagementRejected("INVALID_COMMAND");
    }
    store.enqueue(binding, commandId, now, expiresAt, command);
  }
}
