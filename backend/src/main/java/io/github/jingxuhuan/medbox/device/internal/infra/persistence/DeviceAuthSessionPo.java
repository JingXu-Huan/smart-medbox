package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device_auth_session")
public class DeviceAuthSessionPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private String deviceId;
  private Long bindingEpoch;
  private UUID createdBy;
  private Instant createdAt;
  private Instant revokedAt;
  private UUID revokedBy;
  private String revocationReason;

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

  public Long getBindingEpoch() {
    return bindingEpoch;
  }

  public void setBindingEpoch(Long bindingEpoch) {
    this.bindingEpoch = bindingEpoch;
  }

  public UUID getCreatedBy() {
    return createdBy;
  }

  public void setCreatedBy(UUID createdBy) {
    this.createdBy = createdBy;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getRevokedAt() {
    return revokedAt;
  }

  public void setRevokedAt(Instant revokedAt) {
    this.revokedAt = revokedAt;
  }

  public UUID getRevokedBy() {
    return revokedBy;
  }

  public void setRevokedBy(UUID revokedBy) {
    this.revokedBy = revokedBy;
  }

  public String getRevocationReason() {
    return revocationReason;
  }

  public void setRevocationReason(String revocationReason) {
    this.revocationReason = revocationReason;
  }
}
