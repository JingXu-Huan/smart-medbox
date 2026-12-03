package io.github.jingxuhuan.medbox.device.internal.application;

import java.time.Instant;

/** Basic per-key sliding-window rate limiter for anonymous pairing endpoints. */
public interface DeviceRateLimiter {
  boolean allow(String bucketKey, int maxRequests, long windowSeconds, Instant now);
}
