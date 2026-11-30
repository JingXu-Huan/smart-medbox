package io.github.jingxuhuan.medbox.device;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.device.domain.MqttTopics;
import org.junit.jupiter.api.Test;

class MqttTopicsTest {
  @Test
  void rejectsTopicInjection() {
    for (String id :
        new String[] {"", "../other", "+", "#", "box/other", "box id", "a".repeat(65)}) {
      assertThrows(
          IllegalArgumentException.class, () -> MqttTopics.forDevice(id, MqttTopics.Kind.PLAN));
    }
    assertThrows(
        IllegalArgumentException.class, () -> MqttTopics.forDevice(null, MqttTopics.Kind.PLAN));
  }

  @Test
  void usesDeviceNamespace() {
    assertEquals(
        "medbox/demo-box_01/cmd/plan", MqttTopics.forDevice("demo-box_01", MqttTopics.Kind.PLAN));
  }
}
