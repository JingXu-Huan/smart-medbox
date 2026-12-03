package io.github.jingxuhuan.medbox.device.internal.application;

import io.github.jingxuhuan.medbox.device.internal.domain.DeviceConnectionStatus;

/** Manages live device WebSocket connections and reports verified online status. */
public interface DeviceConnectionRegistry {
  void disconnectDevice(String deviceId, String reason);

  /**
   * Returns ONLINE only when an open WebSocket session verified for this exact (deviceId,
   * bindingEpoch) is currently held; otherwise returns UNKNOWN rather than guessing OFFLINE.
   */
  default DeviceConnectionStatus connectionStatus(String deviceId, long bindingEpoch) {
    return DeviceConnectionStatus.UNKNOWN;
  }
}
