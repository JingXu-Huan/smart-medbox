package io.github.jingxuhuan.medbox.device.internal.infra.ws;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.SubProtocolCapable;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * Handles authenticated device WebSocket sessions: sends SESSION_WELCOME upon open and replies
 * PONG to PING frames so paired devices cleanly reach online status.
 */
final class DeviceWebSocketHandler extends TextWebSocketHandler implements SubProtocolCapable {
  private static final Logger LOG = LoggerFactory.getLogger(DeviceWebSocketHandler.class);
  private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

  private final DeviceWebSocketRegistry registry;
  private final ObjectMapper objectMapper;
  private final Clock clock;

  DeviceWebSocketHandler(
      DeviceWebSocketRegistry registry, ObjectMapper objectMapper, Clock clock) {
    this.registry = registry;
    this.objectMapper = objectMapper;
    this.clock = clock;
  }

  @Override
  public List<String> getSubProtocols() {
    return List.of(DeviceWsHandshakeInterceptor.APP_PROTOCOL);
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession session) throws IOException {
    String deviceId = (String) session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_DEVICE_ID);
    Long bindingEpoch =
        (Long) session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_BINDING_EPOCH);
    UUID connectionId =
        (UUID) session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_CONNECTION_ID);
    if (deviceId == null || bindingEpoch == null || connectionId == null) {
      session.close(CloseStatus.POLICY_VIOLATION);
      return;
    }

    registry.register(deviceId, session);
    Instant now = clock.instant();
    LOG.info(
        "Device WebSocket connected: deviceId={} bindingEpoch={} connectionId={}",
        deviceId,
        bindingEpoch,
        connectionId);

    Map<String, Object> data = new LinkedHashMap<>();
    data.put("connectionId", connectionId.toString());
    data.put("bindingEpoch", bindingEpoch);
    data.put("serverTime", now.toString());
    data.put("latestPlanId", null);
    data.put("latestPlanVersion", null);

    sendEnvelope(session, deviceId, "SESSION_WELCOME", now, data);
  }

  @Override
  protected void handleTextMessage(WebSocketSession session, TextMessage message)
      throws IOException {
    String deviceId = (String) session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_DEVICE_ID);
    if (deviceId == null) {
      session.close(CloseStatus.POLICY_VIOLATION);
      return;
    }
    Map<String, Object> frame;
    try {
      frame = objectMapper.readValue(message.getPayload(), MAP_TYPE);
    } catch (RuntimeException malformed) {
      return;
    }
    Object typeObj = frame.get("type");
    if (!(typeObj instanceof String type)) return;

    Instant now = clock.instant();
    if ("PING".equals(type)) {
      sendEnvelope(session, deviceId, "PONG", now, Map.of("timestamp", now.toString()));
    }
  }

  @Override
  public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
    String deviceId = (String) session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_DEVICE_ID);
    if (deviceId != null) {
      registry.unregister(deviceId, session);
      LOG.info("Device WebSocket closed: deviceId={} code={}", deviceId, status.getCode());
    }
  }

  private void sendEnvelope(
      WebSocketSession session, String deviceId, String type, Instant now, Map<String, Object> data)
      throws IOException {
    Map<String, Object> envelope = new LinkedHashMap<>();
    envelope.put("schemaVersion", "1.0");
    envelope.put("type", type);
    envelope.put("messageId", UUID.randomUUID().toString());
    envelope.put("deviceId", deviceId);
    envelope.put("occurredAt", now.toString());
    envelope.put("connectionId", null);
    envelope.put("data", data);
    session.sendMessage(new TextMessage(objectMapper.writeValueAsString(envelope)));
  }
}
