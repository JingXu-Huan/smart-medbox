package io.github.jingxuhuan.medbox.agent.external;

/** Stable, non-sensitive failures. Never includes source text or provider response bodies. */
public final class ExtractionException extends RuntimeException {
  public enum Code {
    INVALID_INPUT,
    AGENT_DISABLED,
    MODEL_NOT_CONFIGURED,
    MODEL_TIMEOUT,
    PROVIDER_UNAVAILABLE,
    PROVIDER_REJECTED,
    INVALID_MODEL_RESPONSE,
    MODEL_REFUSED,
    LOOP_LIMIT_REACHED
  }

  private final Code code;

  public ExtractionException(Code code) {
    super(code.name());
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
