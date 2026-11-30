package io.github.jingxuhuan.medbox.device.infrastructure;

import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Fail-closed placeholder until binding-aware credentials and ACLs are implemented. */
@RestController
public class MqttAccessController {
  @PostMapping({"/internal/mqtt/authn", "/internal/mqtt/authz"})
  Map<String, String> deny() {
    return Map.of("result", "deny");
  }
}
