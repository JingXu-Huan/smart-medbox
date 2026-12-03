package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device_pairing_session")
public class DevicePairingSessionPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private String deviceId;
  private String deviceKind;
  private String deviceModel;
  private Integer slotCount;
  private String deviceFingerprint;
  private String pairingTokenDigest;
  private String shortCodeDigest;
  private String claimTokenDigest;
  private String status;
  private UUID targetPatientId;
  private UUID confirmedBy;
  private String confirmIdempotencyKey;
  private UUID confirmedBindingId;
  private Long confirmedEpoch;
  private UUID claimedSessionId;
  private Instant createdAt;
  private Instant expiresAt;
  private Instant confirmedAt;
  private Instant claimExpiresAt;
  private Instant claimedAt;

  public UUID getId() {
    return id;
  }

  public void setId(UUID id) {
    this.id = id;
  }

  public String getDeviceId() {
    return deviceId;
  }

  public void setDeviceId(String deviceId) {
    this.deviceId = deviceId;
  }

  public String getDeviceKind() {
    return deviceKind;
  }

  public void setDeviceKind(String deviceKind) {
    this.deviceKind = deviceKind;
  }

  public String getDeviceModel() {
    return deviceModel;
  }

  public void setDeviceModel(String deviceModel) {
    this.deviceModel = deviceModel;
  }

  public Integer getSlotCount() {
    return slotCount;
  }

  public void setSlotCount(Integer slotCount) {
    this.slotCount = slotCount;
  }

  public String getDeviceFingerprint() {
    return deviceFingerprint;
  }

  public void setDeviceFingerprint(String deviceFingerprint) {
    this.deviceFingerprint = deviceFingerprint;
  }

  public String getPairingTokenDigest() {
    return pairingTokenDigest;
  }

  public void setPairingTokenDigest(String pairingTokenDigest) {
    this.pairingTokenDigest = pairingTokenDigest;
  }

  public String getShortCodeDigest() {
    return shortCodeDigest;
  }

  public void setShortCodeDigest(String shortCodeDigest) {
    this.shortCodeDigest = shortCodeDigest;
  }

  public String getClaimTokenDigest() {
    return claimTokenDigest;
  }

  public void setClaimTokenDigest(String claimTokenDigest) {
    this.claimTokenDigest = claimTokenDigest;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public UUID getTargetPatientId() {
    return targetPatientId;
  }

  public void setTargetPatientId(UUID targetPatientId) {
    this.targetPatientId = targetPatientId;
  }

  public UUID getConfirmedBy() {
    return confirmedBy;
  }

  public void setConfirmedBy(UUID confirmedBy) {
    this.confirmedBy = confirmedBy;
  }

  public String getConfirmIdempotencyKey() {
    return confirmIdempotencyKey;
  }

  public void setConfirmIdempotencyKey(String confirmIdempotencyKey) {
    this.confirmIdempotencyKey = confirmIdempotencyKey;
  }

  public UUID getConfirmedBindingId() {
    return confirmedBindingId;
  }

  public void setConfirmedBindingId(UUID confirmedBindingId) {
    this.confirmedBindingId = confirmedBindingId;
  }

  public Long getConfirmedEpoch() {
    return confirmedEpoch;
  }

  public void setConfirmedEpoch(Long confirmedEpoch) {
    this.confirmedEpoch = confirmedEpoch;
  }

  public UUID getClaimedSessionId() {
    return claimedSessionId;
  }

  public void setClaimedSessionId(UUID claimedSessionId) {
    this.claimedSessionId = claimedSessionId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getExpiresAt() {
    return expiresAt;
  }

  public void setExpiresAt(Instant expiresAt) {
    this.expiresAt = expiresAt;
  }

  public Instant getConfirmedAt() {
    return confirmedAt;
  }

  public void setConfirmedAt(Instant confirmedAt) {
    this.confirmedAt = confirmedAt;
  }

  public Instant getClaimExpiresAt() {
    return claimExpiresAt;
  }

  public void setClaimExpiresAt(Instant claimExpiresAt) {
    this.claimExpiresAt = claimExpiresAt;
  }

  public Instant getClaimedAt() {
    return claimedAt;
  }

  public void setClaimedAt(Instant claimedAt) {
    this.claimedAt = claimedAt;
  }
}
