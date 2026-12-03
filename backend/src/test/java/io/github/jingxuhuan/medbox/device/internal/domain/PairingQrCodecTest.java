package io.github.jingxuhuan.medbox.device.internal.domain;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec.ParsedQrUri;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec.ParsedShortCode;
import org.junit.jupiter.api.Test;

class PairingQrCodecTest {
  @Test
  void buildsAndParsesV1QrPayloadAndShortCode() {
    String payload =
        PairingQrCodec.buildQrPayload(
            "vbox-7f3a9c21",
            DeviceKind.VIRTUAL,
            "MB6-V1",
            6,
            "9A4F2C1E",
            "k9X2mP7qR4sT8vW1yZ3bN5cD6fG0hJ12");

    var parsed = PairingQrCodec.parsePairingInput(payload);
    assertInstanceOf(ParsedQrUri.class, parsed);
    var qr = (ParsedQrUri) parsed;
    assertEquals("vbox-7f3a9c21", qr.deviceId());
    assertEquals(DeviceKind.VIRTUAL, qr.deviceKind());
    assertEquals("MB6-V1", qr.deviceModel());
    assertEquals(6, qr.slotCount());
    assertEquals("9A4F2C1E", qr.fingerprint());

    var shortCode = PairingQrCodec.parsePairingInput("  mb6-9a4f-7k2p9x ");
    assertInstanceOf(ParsedShortCode.class, shortCode);
    assertEquals("MB6-9A4F-7K2P9X", ((ParsedShortCode) shortCode).normalizedShortCode());
  }

  @Test
  void rejectsMalformedOrForeignPairingInputs() {
    assertThrows(
        DevicePairingException.class,
        () -> PairingQrCodec.parsePairingInput("https://example.com/bind?v=1"));
    assertThrows(
        DevicePairingException.class,
        () ->
            PairingQrCodec.parsePairingInput(
                "medbox://bind?v=2&did=vbox-1&k=V&m=MB6-V1&s=6&fp=9A4F2C1E&pt=abcdefghijklmnop"));
    assertThrows(
        DevicePairingException.class,
        () ->
            PairingQrCodec.parsePairingInput(
                "medbox://bind?v=1&did=bad/id&k=V&m=MB6-V1&s=6&fp=9A4F2C1E&pt=abcdefghijklmnop"));
    assertThrows(DevicePairingException.class, () -> PairingQrCodec.parsePairingInput("NOT-A-CODE"));
  }
}
