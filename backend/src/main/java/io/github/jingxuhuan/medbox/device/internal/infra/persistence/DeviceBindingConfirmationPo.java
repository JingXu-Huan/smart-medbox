package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device_binding_confirmation")
public class DeviceBindingConfirmationPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private UUID actorId;
  private String idempotencyKey;
  private UUID patientId;
  private String requestFingerprint;
  private String status;
  private UUID bindingId;
  private String deviceId;
  private Long bindingEpoch;
  private Instant boundAt;
  private String rejectionCode;
  private Instant createdAt;
  private Instant updatedAt;

  public UUID getId() {
    return id;
  }

  public void setId(UUID id) {
    this.id = id;
  }

  public UUID getActorId() {
    return actorId;
  }

  public void setActorId(UUID actorId) {
    this.actorId = actorId;
  }

  public String getIdempotencyKey() {
    return idempotencyKey;
  }

  public void setIdempotencyKey(String idempotencyKey) {
    this.idempotencyKey = idempotencyKey;
  }

  public UUID getPatientId() {
    return patientId;
  }

  public void setPatientId(UUID patientId) {
    this.patientId = patientId;
  }

  public String getRequestFingerprint() {
    return requestFingerprint;
  }

  public void setRequestFingerprint(String requestFingerprint) {
    this.requestFingerprint = requestFingerprint;
  }

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public UUID getBindingId() {
    return bindingId;
  }

  public void setBindingId(UUID bindingId) {
    this.bindingId = bindingId;
  }

  public String getDeviceId() {
    return deviceId;
  }

  public void setDeviceId(String deviceId) {
    this.deviceId = deviceId;
  }

  public Long getBindingEpoch() {
    return bindingEpoch;
  }

  public void setBindingEpoch(Long bindingEpoch) {
    this.bindingEpoch = bindingEpoch;
  }

  public Instant getBoundAt() {
    return boundAt;
  }

  public void setBoundAt(Instant boundAt) {
    this.boundAt = boundAt;
  }

  public String getRejectionCode() {
    return rejectionCode;
  }

  public void setRejectionCode(String rejectionCode) {
    this.rejectionCode = rejectionCode;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
