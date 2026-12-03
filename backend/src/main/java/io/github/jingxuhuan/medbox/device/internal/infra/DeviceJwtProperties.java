package io.github.jingxuhuan.medbox.device.internal.infra;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "medbox.device.jwt")
public record DeviceJwtProperties(
    String issuer,
    String audience,
    String keyId,
    String secret) {
  public DeviceJwtProperties {
    issuer = (issuer == null || issuer.isBlank()) ? "smart-medbox" : issuer.trim();
    audience = (audience == null || audience.isBlank()) ? "medbox-device" : audience.trim();
    keyId = (keyId == null || keyId.isBlank()) ? "dev-hs256-1" : keyId.trim();
    secret = secret == null ? "" : secret.trim();
  }
}
