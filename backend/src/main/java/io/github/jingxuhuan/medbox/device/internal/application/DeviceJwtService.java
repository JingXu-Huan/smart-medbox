package io.github.jingxuhuan.medbox.device.internal.application;

import io.github.jingxuhuan.medbox.device.internal.domain.DeviceJwtClaims;
import java.time.Instant;
import java.util.UUID;

/** Signs and strictly verifies 72-hour HS256 device JWTs (RFC 8725). */
public interface DeviceJwtService {
  record SignedDeviceJwt(String accessToken, UUID jti, Instant issuedAt, Instant expiresAt) {
    @Override
    public String toString() {
      return "SignedDeviceJwt[accessToken=REDACTED, jti=" + jti + ", expiresAt=" + expiresAt + "]";
    }
  }

  SignedDeviceJwt issue(String deviceId, long bindingEpoch, UUID sessionId, Instant now);

  DeviceJwtClaims verify(String rawToken, Instant now);
}
