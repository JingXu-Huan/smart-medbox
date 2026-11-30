package io.github.jingxuhuan.medbox.shared;

import io.github.jingxuhuan.medbox.device.domain.MqttTopics;
import java.util.Arrays;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProjectController {
  @GetMapping("/api/v1/project")
  Map<String, Object> project() {
    return Map.of(
        "name", "smart-medbox",
        "stage", "scaffold",
        "businessReady", false,
        "database", "PostgreSQL",
        "protocol", "MQTT 5.0",
        "topics",
            Arrays.stream(MqttTopics.Kind.values())
                .map(kind -> "medbox/{id}/" + kind.suffix())
                .toList());
  }
}
