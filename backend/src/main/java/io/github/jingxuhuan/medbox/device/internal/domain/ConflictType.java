package io.github.jingxuhuan.medbox.device.internal.domain;

public enum ConflictType {
  NONE,
  PATIENT_HAS_DEVICE,
  DEVICE_BOUND_OTHER,
  BOTH;

  public static ConflictType of(boolean patientHasOtherDevice, boolean deviceBoundToOtherPatient) {
    if (patientHasOtherDevice && deviceBoundToOtherPatient) return BOTH;
    if (patientHasOtherDevice) return PATIENT_HAS_DEVICE;
    if (deviceBoundToOtherPatient) return DEVICE_BOUND_OTHER;
    return NONE;
  }
}
