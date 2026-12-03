package io.github.jingxuhuan.medbox.device.internal.infra.ws;

import io.github.jingxuhuan.medbox.device.internal.application.DeviceConnectionRegistry;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceConnectionStatus;
import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;

@Component
@Profile("!local")
class DeviceWebSocketRegistry implements DeviceConnectionRegistry {
  private static final Logger LOG = LoggerFactory.getLogger(DeviceWebSocketRegistry.class);
  private final ConcurrentHashMap<String, WebSocketSession> activeSessions =
      new ConcurrentHashMap<>();

  void register(String deviceId, WebSocketSession session) {
    WebSocketSession previous = activeSessions.put(deviceId, session);
    if (previous != null && previous != session && previous.isOpen()) {
      closeQuietly(previous, new CloseStatus(4001, "SUPERSEDED"));
    }
  }

  void unregister(String deviceId, WebSocketSession session) {
    activeSessions.remove(deviceId, session);
  }

  @Override
  public void disconnectDevice(String deviceId, String reason) {
    WebSocketSession session = activeSessions.remove(deviceId);
    if (session != null && session.isOpen()) {
      LOG.info("Disconnecting device WebSocket: deviceId={} reason={}", deviceId, reason);
      closeQuietly(session, new CloseStatus(4002, reason));
    }
  }

  @Override
  public DeviceConnectionStatus connectionStatus(String deviceId, long bindingEpoch) {
    WebSocketSession session = activeSessions.get(deviceId);
    if (session == null || !session.isOpen()) {
      return DeviceConnectionStatus.UNKNOWN;
    }
    Object epoch = session.getAttributes().get(DeviceWsHandshakeInterceptor.ATTR_BINDING_EPOCH);
    if (epoch instanceof Long activeEpoch && activeEpoch == bindingEpoch) {
      return DeviceConnectionStatus.ONLINE;
    }
    return DeviceConnectionStatus.UNKNOWN;
  }

  private static void closeQuietly(WebSocketSession session, CloseStatus status) {
    try {
      session.close(status);
    } catch (IOException ignored) {
      // Best-effort close on revocation or supersession.
    }
  }
}
