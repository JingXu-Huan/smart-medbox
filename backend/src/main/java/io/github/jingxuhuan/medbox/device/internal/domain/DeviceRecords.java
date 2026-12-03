package io.github.jingxuhuan.medbox.device.internal.domain;

import java.time.Instant;
import java.util.UUID;

/** Persistence-facing domain snapshots for device pairing, binding, authorization, and WS tickets. */
public final class DeviceRecords {
  private DeviceRecords() {}

  public record DeviceRecord(
      String id,
      UUID patientId,
      long bindingEpoch,
      Long appliedPlanVersion,
      DeviceKind deviceKind,
      String deviceModel,
      int slotCount,
      String deviceFingerprint,
      String status,
      Instant createdAt) {
    public boolean active() {
      return "ACTIVE".equals(status);
    }
  }

  public record DeviceBindingRecord(
      UUID id,
      String deviceId,
      long bindingEpoch,
      UUID patientId,
      UUID boundBy,
      Instant boundAt,
      UUID unboundBy,
      Instant unboundAt) {
    public boolean active() {
      return unboundAt == null;
    }
  }

  public record PairingSessionRecord(
      UUID id,
      String deviceId,
      DeviceKind deviceKind,
      String deviceModel,
      int slotCount,
      String deviceFingerprint,
      String pairingTokenDigest,
      String shortCodeDigest,
      String claimTokenDigest,
      PairingSessionStatus status,
      UUID targetPatientId,
      UUID confirmedBy,
      String confirmIdempotencyKey,
      UUID confirmedBindingId,
      Long confirmedEpoch,
      UUID claimedSessionId,
      Instant createdAt,
      Instant expiresAt,
      Instant confirmedAt,
      Instant claimExpiresAt,
      Instant claimedAt) {}

  public record DeviceAuthSessionRecord(
      UUID id,
      String deviceId,
      long bindingEpoch,
      UUID createdBy,
      Instant createdAt,
      Instant revokedAt,
      UUID revokedBy,
      String revocationReason) {
    public boolean active() {
      return revokedAt == null;
    }
  }

  public record WsTicketRecord(
      UUID id,
      String deviceId,
      UUID sessionId,
      long bindingEpoch,
      Instant createdAt,
      Instant expiresAt,
      Instant consumedAt) {}

  public record BindingConfirmationRecord(
      UUID id,
      UUID actorId,
      String idempotencyKey,
      UUID patientId,
      String requestFingerprint,
      ConfirmationStatus status,
      UUID bindingId,
      String deviceId,
      Long bindingEpoch,
      Instant boundAt,
      String rejectionCode,
      Instant createdAt,
      Instant updatedAt) {}
}
