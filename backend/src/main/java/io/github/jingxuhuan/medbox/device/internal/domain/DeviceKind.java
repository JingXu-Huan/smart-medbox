package io.github.jingxuhuan.medbox.device.internal.domain;

public enum DeviceKind {
  VIRTUAL("V"),
  HARDWARE("H");

  private final String qrCode;

  DeviceKind(String qrCode) {
    this.qrCode = qrCode;
  }

  public String qrCode() {
    return qrCode;
  }

  public static DeviceKind fromQrCode(String code) {
    if ("V".equals(code)) return VIRTUAL;
    if ("H".equals(code)) return HARDWARE;
    return null;
  }

  public static DeviceKind fromName(String name) {
    if (name == null) return null;
    return switch (name.trim().toUpperCase()) {
      case "VIRTUAL", "V" -> VIRTUAL;
      case "HARDWARE", "H" -> HARDWARE;
      default -> null;
    };
  }
}
