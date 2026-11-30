package io.github.jingxuhuan.medbox.device.domain;

import java.util.Objects;
import java.util.regex.Pattern;

public final class MqttTopics {
  private static final Pattern DEVICE_ID = Pattern.compile("[A-Za-z0-9_-]{1,64}");

  private MqttTopics() {}

  public enum Kind {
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

    public String suffix() {
      return suffix;
    }
  }

  public static String forDevice(String deviceId, Kind kind) {
    if (deviceId == null || !DEVICE_ID.matcher(deviceId).matches()) {
      throw new IllegalArgumentException("Invalid device identifier");
    }
    return "medbox/" + deviceId + "/" + Objects.requireNonNull(kind).suffix();
  }
}
