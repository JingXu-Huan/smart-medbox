package io.github.jingxuhuan.medbox.device.internal.infra;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class Hs256DeviceJwtServiceTest {
  private static final Instant NOW = Instant.parse("2026-12-03T08:00:00Z");
  private static final String SECRET = "synthetic-test-secret-at-least-32-bytes-long!!";

  @Test
  void issuesAndVerifies72HourDeviceJwtAndRejectsTamperingOrExpiry() {
    var props = new DeviceJwtProperties("smart-medbox", "medbox-device", "kid-1", SECRET);
    var service = new Hs256DeviceJwtService(props, new ObjectMapper());
    UUID sid = UUID.randomUUID();

    var signed = service.issue("vbox-01", 3L, sid, NOW);
    assertEquals(NOW.plusSeconds(72 * 3600), signed.expiresAt());
    assertFalse(signed.toString().contains(signed.accessToken()));

    var verified = service.verify(signed.accessToken(), NOW.plusSeconds(60));
    assertEquals("vbox-01", verified.deviceId());
    assertEquals(3L, verified.bindingEpoch());
    assertEquals(sid, verified.sessionId());
    assertEquals(signed.jti(), verified.jti());

    // Tampered token rejected
    String tampered = signed.accessToken().substring(0, signed.accessToken().length() - 2) + "xx";
    assertThrows(DevicePairingException.class, () -> service.verify(tampered, NOW.plusSeconds(60)));

    // Expired token rejected
    assertThrows(
        DevicePairingException.class,
        () -> service.verify(signed.accessToken(), NOW.plusSeconds(72 * 3600)));

    // Different kid rejected
    var otherKid = new Hs256DeviceJwtService(
        new DeviceJwtProperties("smart-medbox", "medbox-device", "kid-2", SECRET),
        new ObjectMapper());
    assertThrows(
        DevicePairingException.class,
        () -> otherKid.verify(signed.accessToken(), NOW.plusSeconds(60)));
  }

  @Test
  void failsClosedWhenSecretIsUnconfiguredOrTooShort() {
    var weak = new Hs256DeviceJwtService(
        new DeviceJwtProperties("smart-medbox", "medbox-device", "kid-1", "too-short"),
        new ObjectMapper());
    assertThrows(
        IllegalStateException.class, () -> weak.issue("vbox-01", 1L, UUID.randomUUID(), NOW));
  }
}
