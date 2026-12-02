package io.github.jingxuhuan.medbox.device.internal.infrastructure.mqtt;

import java.util.Objects;
import java.util.regex.Pattern;

final class MqttTopics {
  private static final Pattern DEVICE_ID = Pattern.compile("[A-Za-z0-9_-]{1,64}");

  private MqttTopics() {}

  enum Kind {
    PLAN("cmd/plan"),
    REMIND("cmd/remind"),
    ACK("event/ack"),
    INTAKE("event/intake"),
    DEVICE("event/device"),
    ONLINE("state/online");

    private final String suffix;

    Kind(String suffix) {
      this.suffix = suffix;
    }

    String suffix() {
      return suffix;
    }
  }

  static String forDevice(String deviceId, Kind kind) {
    if (deviceId == null || !DEVICE_ID.matcher(deviceId).matches()) {
      throw new IllegalArgumentException("Invalid device identifier");
    }
    return "medbox/" + deviceId + "/" + Objects.requireNonNull(kind).suffix();
  }
}
