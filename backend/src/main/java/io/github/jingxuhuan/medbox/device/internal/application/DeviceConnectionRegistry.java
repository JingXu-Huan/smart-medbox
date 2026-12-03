package io.github.jingxuhuan.medbox.device.internal.application;

/** Disconnects active device WebSocket sessions after binding/revocation transactions commit. */
public interface DeviceConnectionRegistry {
  void disconnectDevice(String deviceId, String reason);
}
