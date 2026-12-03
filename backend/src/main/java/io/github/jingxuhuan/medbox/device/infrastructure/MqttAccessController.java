package io.github.jingxuhuan.medbox.device.infrastructure;

import static io.github.jingxuhuan.medbox.device.application.DemoCredentials.DEVICE;
import static io.github.jingxuhuan.medbox.device.application.DemoCredentials.SERVICE;
import static io.github.jingxuhuan.medbox.device.domain.MqttTopics.Kind.*;

import io.github.jingxuhuan.medbox.device.application.DemoCredentials;
import io.github.jingxuhuan.medbox.device.domain.MqttTopics;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MqttAccessController {
  private final Optional<DemoCredentials> demo;

  MqttAccessController(Optional<DemoCredentials> demo) {
    this.demo = demo;
  }

  @PostMapping("/internal/mqtt/authn")
  Map<String, String> authenticate(@RequestBody(required = false) Map<String, String> request) {
    return decision(
        request != null
            && demo.isPresent()
            && demo.get()
                .mqtt(request.get("username"), request.get("clientid"), request.get("password")));
  }

  @PostMapping("/internal/mqtt/authz")
  Map<String, String> authorize(@RequestBody(required = false) Map<String, String> request) {
    if (request == null || demo.isEmpty()) return decision(false);
    String username = request.getOrDefault("username", "");
    String topic = request.getOrDefault("topic", "");
    String action = request.getOrDefault("action", "");
    if (!username.equals(request.get("clientid"))) return decision(false);
    String plan = MqttTopics.forDevice(DEVICE, PLAN);
    String ack = MqttTopics.forDevice(DEVICE, ACK);
    String intake = MqttTopics.forDevice(DEVICE, INTAKE);
    return decision(
        switch (username) {
          case DEVICE ->
              ("subscribe".equals(action) && plan.equals(topic))
                  || ("publish".equals(action) && Set.of(ack, intake).contains(topic));
          case SERVICE ->
              ("publish".equals(action) && plan.equals(topic))
                  || ("subscribe".equals(action) && Set.of(ack, intake).contains(topic));
          default -> false;
        });
  }

  private Map<String, String> decision(boolean allow) {
    return Map.of("result", allow ? "allow" : "deny");
  }
}
