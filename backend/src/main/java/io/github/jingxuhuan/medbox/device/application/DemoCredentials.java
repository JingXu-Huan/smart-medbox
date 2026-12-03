package io.github.jingxuhuan.medbox.device.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("demo")
public class DemoCredentials {
  public static final String DEVICE = "demo-box-01";
  public static final String SERVICE = "medbox-demo-service";

  private final String admin;
  private final String box;
  private final String service;

  public DemoCredentials(
      @Value("${DEMO_ADMIN_TOKEN:}") String admin,
      @Value("${DEMO_DEVICE_TOKEN:}") String box,
      @Value("${DEMO_SERVICE_TOKEN:}") String service) {
    if (admin.length() < 24
        || box.length() < 24
        || service.length() < 24
        || admin.equals(box)
        || box.equals(service)
        || service.equals(admin)) {
      throw new IllegalArgumentException(
          "Configure three distinct demo tokens of at least 24 characters");
    }
    this.admin = admin;
    this.box = box;
    this.service = service;
  }

  static boolean matches(String expected, String supplied) {
    return supplied != null
        && MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8));
  }

  public boolean operator(String authorization) {
    return matches("Bearer " + admin, authorization);
  }

  public boolean mqtt(String username, String clientId, String supplied) {
    return username != null
        && username.equals(clientId)
        && (DEVICE.equals(username) && matches(box, supplied)
            || SERVICE.equals(username) && matches(service, supplied));
  }

  public byte[] servicePassword() {
    return service.getBytes(StandardCharsets.UTF_8);
  }
}
