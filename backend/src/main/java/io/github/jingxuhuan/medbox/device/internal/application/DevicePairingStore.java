package io.github.jingxuhuan.medbox.device.internal.application;

import io.github.jingxuhuan.medbox.device.internal.domain.DeviceKind;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.BindingConfirmationRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceAuthSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceBindingRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.PairingSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Repository port participating in caller transactions for device pairing and binding. */
public interface DevicePairingStore {
  Optional<DeviceRecord> findDevice(String deviceId);

  /** At most two current pointers, sufficient to detect ambiguous historical data. */
  List<DeviceRecord> findDevicesByPatient(UUID patientId);

  Optional<DeviceRecord> lockDevice(String deviceId);

  void insertDevice(
      String deviceId,
      DeviceKind kind,
      String model,
      int slotCount,
      String fingerprint,
      Instant now);

  void updateDeviceBindingPointer(
      String deviceId,
      UUID patientId,
      long bindingEpoch,
      boolean clearAppliedPlanVersion,
      DeviceKind kind,
      String model,
      String fingerprint);

  Optional<DeviceBindingRecord> findActiveBindingByDevice(String deviceId);

  Optional<DeviceBindingRecord> lockActiveBindingByDevice(String deviceId);

  Optional<DeviceBindingRecord> findActiveBindingByPatient(UUID patientId);

  long findMaxBindingEpoch(String deviceId);

  void insertBinding(
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      UUID patientId,
      UUID boundBy,
      Instant boundAt);

  void closeActiveBinding(UUID bindingId, UUID unboundBy, Instant unboundAt);

  void cancelPendingPairingSessions(String deviceId);

  void insertPairingSession(
      UUID id,
      String deviceId,
      DeviceKind deviceKind,
      String deviceModel,
      int slotCount,
      String fingerprint,
      String pairingTokenDigest,
      String shortCodeDigest,
      String claimTokenDigest,
      Instant createdAt,
      Instant expiresAt);

  Optional<PairingSessionRecord> findPairingSessionById(UUID pairingId);

  Optional<PairingSessionRecord> lockPairingSessionById(UUID pairingId);

  Optional<PairingSessionRecord> findPairingSessionByTokenDigest(String pairingTokenDigest);

  Optional<PairingSessionRecord> lockPairingSessionByTokenDigest(String pairingTokenDigest);

  Optional<PairingSessionRecord> findPairingSessionByShortCodeDigest(String shortCodeDigest);

  Optional<PairingSessionRecord> lockPairingSessionByShortCodeDigest(String shortCodeDigest);

  Optional<PairingSessionRecord> findPairingSessionByIdempotencyKey(
      UUID confirmedBy, String idempotencyKey);

  void markPairingExpired(UUID pairingId);

  void markPairingCancelled(UUID pairingId);

  void markPairingConfirmed(
      UUID pairingId,
      UUID targetPatientId,
      UUID confirmedBy,
      String confirmIdempotencyKey,
      UUID confirmedBindingId,
      long confirmedEpoch,
      Instant confirmedAt,
      Instant claimExpiresAt);

  void markPairingClaimed(UUID pairingId, UUID claimedSessionId, Instant claimedAt);

  Optional<DeviceAuthSessionRecord> findAuthSessionById(UUID sessionId);

  Optional<DeviceAuthSessionRecord> lockActiveAuthSessionByDevice(String deviceId);

  void insertAuthSession(
      UUID sessionId, String deviceId, long bindingEpoch, UUID createdBy, Instant createdAt);

  void revokeActiveAuthSessionsForDevice(
      String deviceId, UUID revokedBy, Instant revokedAt, String reason);

  void insertWsTicket(
      UUID ticketId,
      String deviceId,
      UUID sessionId,
      long bindingEpoch,
      String ticketDigest,
      Instant createdAt,
      Instant expiresAt);

  Optional<WsTicketRecord> consumeWsTicket(String deviceId, String ticketDigest, Instant now);

  Optional<BindingConfirmationRecord> findConfirmation(UUID actorId, String idempotencyKey);

  boolean tryInsertPendingConfirmation(
      UUID id,
      UUID actorId,
      String idempotencyKey,
      UUID patientId,
      String requestFingerprint,
      Instant now);

  boolean tryInsertCancelledConfirmation(
      UUID id, UUID actorId, String idempotencyKey, UUID patientId, Instant now);

  Optional<BindingConfirmationRecord> lockConfirmation(UUID actorId, String idempotencyKey);

  Optional<BindingConfirmationRecord> tryLockConfirmationNoWait(
      UUID actorId, String idempotencyKey);

  void markConfirmationSucceeded(
      UUID confirmationId,
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      Instant boundAt,
      Instant now);
}
