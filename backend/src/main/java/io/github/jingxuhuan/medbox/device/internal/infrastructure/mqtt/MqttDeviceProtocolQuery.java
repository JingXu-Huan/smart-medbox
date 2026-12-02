package io.github.jingxuhuan.medbox.device.internal.infrastructure.mqtt;

import io.github.jingxuhuan.medbox.device.external.DeviceProtocolQuery;
import java.util.Arrays;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class MqttDeviceProtocolQuery implements DeviceProtocolQuery {
  @Override
  public List<String> topicTemplates() {
    return Arrays.stream(MqttTopics.Kind.values())
        .map(kind -> "medbox/{id}/" + kind.suffix())
        .toList();
  }
}
