package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("device")
public class DevicePo {
  @TableId(type = IdType.INPUT)
  private String id;

  private UUID patientId;
  private Long bindingEpoch;
  private Long appliedPlanVersion;
  private String deviceKind;
  private String deviceModel;
  private Integer slotCount;
  private String deviceFingerprint;
  private String status;
  private Instant createdAt;

  public String getId() {
    return id;
  }

  public void setId(String id) {
    this.id = id;
  }

  public UUID getPatientId() {
    return patientId;
  }

  public void setPatientId(UUID patientId) {
    this.patientId = patientId;
  }

  public Long getBindingEpoch() {
    return bindingEpoch;
  }

  public void setBindingEpoch(Long bindingEpoch) {
    this.bindingEpoch = bindingEpoch;
  }

  public Long getAppliedPlanVersion() {
    return appliedPlanVersion;
  }

  public void setAppliedPlanVersion(Long appliedPlanVersion) {
    this.appliedPlanVersion = appliedPlanVersion;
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

  public String getStatus() {
    return status;
  }

  public void setStatus(String status) {
    this.status = status;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }
}
