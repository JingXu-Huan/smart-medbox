package io.github.jingxuhuan.medbox.device.internal.application;

public interface DeviceTokenCodec {
  String randomUrlSafeToken(int byteLength);

  String randomFingerprint();

  String randomShortCode(String fingerprint);

  String randomVirtualDeviceId();

  String sha256Hex(String raw);
}
