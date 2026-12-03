package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device_ws_ticket")
public class DeviceWsTicketPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private String deviceId;
  private UUID sessionId;
  private Long bindingEpoch;
  private String ticketDigest;
  private Instant createdAt;
  private Instant expiresAt;
  private Instant consumedAt;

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

  public UUID getSessionId() {
    return sessionId;
  }

  public void setSessionId(UUID sessionId) {
    this.sessionId = sessionId;
  }

  public Long getBindingEpoch() {
    return bindingEpoch;
  }

  public void setBindingEpoch(Long bindingEpoch) {
    this.bindingEpoch = bindingEpoch;
  }

  public String getTicketDigest() {
    return ticketDigest;
  }

  public void setTicketDigest(String ticketDigest) {
    this.ticketDigest = ticketDigest;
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

  public Instant getConsumedAt() {
    return consumedAt;
  }

  public void setConsumedAt(Instant consumedAt) {
    this.consumedAt = consumedAt;
  }
}
