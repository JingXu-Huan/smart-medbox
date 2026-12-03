package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device_binding")
public class DeviceBindingPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private String deviceId;
  private Long bindingEpoch;
  private UUID patientId;
  private UUID boundBy;
  private Instant boundAt;
  private UUID unboundBy;
  private Instant unboundAt;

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

  public UUID getPatientId() {
    return patientId;
  }

  public void setPatientId(UUID patientId) {
    this.patientId = patientId;
  }

  public UUID getBoundBy() {
    return boundBy;
  }

  public void setBoundBy(UUID boundBy) {
    this.boundBy = boundBy;
  }

  public Instant getBoundAt() {
    return boundAt;
  }

  public void setBoundAt(Instant boundAt) {
    this.boundAt = boundAt;
  }

  public UUID getUnboundBy() {
    return unboundBy;
  }

  public void setUnboundBy(UUID unboundBy) {
    this.unboundBy = unboundBy;
  }

  public Instant getUnboundAt() {
    return unboundAt;
  }

  public void setUnboundAt(Instant unboundAt) {
    this.unboundAt = unboundAt;
  }
}
