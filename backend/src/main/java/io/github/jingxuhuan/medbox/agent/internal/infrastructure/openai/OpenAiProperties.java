package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("medbox.agent")
record OpenAiProperties(
    boolean enabled, URI baseUrl, String apiKey, String model, int maxTurns,
    int maxSourceChars, int maxToolCallsPerTurn, int maxResponseBytes,
    int maxOutputTokens, Duration callTimeout, Duration runTimeout) {
  @Override
  public String toString() {
    return "OpenAiProperties[enabled=" + enabled + ", apiKey=<redacted>]";
  }
}
