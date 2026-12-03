package io.github.jingxuhuan.medbox.device.internal.domain;

import java.util.Objects;

/** Stable domain rejection for device pairing, binding, claim, and JWT/WS ticket operations. */
public final class DevicePairingException extends RuntimeException {
  public enum Code {
    INVALID_INPUT(400),
    INVALID_CLAIM_TOKEN(401),
    INVALID_DEVICE_TOKEN(401),
    ACCESS_DENIED(403),
    PAIRING_NOT_FOUND(404),
    DEVICE_NOT_BOUND(404),
    REBIND_CONFIRMATION_REQUIRED(409),
    IDEMPOTENCY_CONFLICT(409),
    CONFIRMATION_CANCELLED(409),
    CONFIRMATION_REJECTED(409),
    CONFIRMATION_PENDING(409),
    PAIRING_ALREADY_USED(409),
    PAIRING_ALREADY_CONFIRMED(409),
    PAIRING_NOT_CONFIRMED(409),
    BINDING_HISTORY_INCONSISTENT(409),
    DEVICE_KIND_MISMATCH(409),
    DEVICE_DISABLED(409),
    PAIRING_EXPIRED(410),
    PAIRING_CANCELLED(410),
    CLAIM_WINDOW_EXPIRED(410),
    RATE_LIMITED(429);

    private final int httpStatus;

    Code(int httpStatus) {
      this.httpStatus = httpStatus;
    }

    public int httpStatus() {
      return httpStatus;
    }
  }

  private final Code code;
  private final ConflictType conflictType;

  public DevicePairingException(Code code) {
    this(code, null);
  }

  public DevicePairingException(Code code, ConflictType conflictType) {
    super(Objects.requireNonNull(code, "code").name());
    this.code = code;
    this.conflictType = conflictType;
  }

  public Code code() {
    return code;
  }

  public ConflictType conflictType() {
    return conflictType;
  }
}
