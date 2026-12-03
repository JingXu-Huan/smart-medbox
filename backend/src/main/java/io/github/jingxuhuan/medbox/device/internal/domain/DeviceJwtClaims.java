package io.github.jingxuhuan.medbox.device.internal.domain;

import java.time.Instant;
import java.util.UUID;

public record DeviceJwtClaims(
    String deviceId,
    long bindingEpoch,
    UUID sessionId,
    UUID jti,
    Instant issuedAt,
    Instant expiresAt) {}
