package io.github.jingxuhuan.medbox.device.internal.infra.ws;

import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService;
import java.time.Clock;
import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import tools.jackson.databind.ObjectMapper;

@Configuration
@EnableWebSocket
@Profile("!local")
class DeviceWebSocketConfiguration implements WebSocketConfigurer {
  private final DevicePairingService pairingService;
  private final DeviceWebSocketRegistry registry;
  private final ObjectMapper objectMapper;
  private final Clock clock;
  private final String allowedOriginPatterns;

  DeviceWebSocketConfiguration(
      DevicePairingService pairingService,
      DeviceWebSocketRegistry registry,
      ObjectMapper objectMapper,
      Clock clock,
      @Value("${medbox.cors.allowed-origin-patterns:}") String allowedOriginPatterns) {
    this.pairingService = pairingService;
    this.registry = registry;
    this.objectMapper = objectMapper;
    this.clock = clock;
    this.allowedOriginPatterns = allowedOriginPatterns;
  }

  @Override
  public void registerWebSocketHandlers(WebSocketHandlerRegistry handlerRegistry) {
    var registration =
        handlerRegistry
            .addHandler(
                new DeviceWebSocketHandler(registry, objectMapper, clock), "/ws/device/{deviceId}")
            .addInterceptors(new DeviceWsHandshakeInterceptor(pairingService));
    String[] origins =
        Arrays.stream(allowedOriginPatterns.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .toArray(String[]::new);
    if (origins.length > 0) {
      registration.setAllowedOriginPatterns(origins);
    }
  }
}
