package io.github.jingxuhuan.medbox.device.internal.infra.ws;

import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

/**
 * Validates the 30-second single-use wsTicket from Sec-WebSocket-Protocol (never URL query params).
 * Expected subprotocol token format: "medbox.ticket.<rawTicket>" (optionally alongside "medbox.v1").
 */
final class DeviceWsHandshakeInterceptor implements HandshakeInterceptor {
  private static final Logger LOG = LoggerFactory.getLogger(DeviceWsHandshakeInterceptor.class);
  static final String PROTOCOL_HEADER = "Sec-WebSocket-Protocol";
  static final String TICKET_PREFIX = "medbox.ticket.";
  static final String APP_PROTOCOL = "medbox.v1";

  static final String ATTR_DEVICE_ID = "medbox.deviceId";
  static final String ATTR_BINDING_EPOCH = "medbox.bindingEpoch";
  static final String ATTR_SESSION_ID = "medbox.authSessionId";
  static final String ATTR_CONNECTION_ID = "medbox.connectionId";

  private final DevicePairingService pairingService;

  DeviceWsHandshakeInterceptor(DevicePairingService pairingService) {
    this.pairingService = pairingService;
  }

  @Override
  public boolean beforeHandshake(
      ServerHttpRequest request,
      ServerHttpResponse response,
      WebSocketHandler wsHandler,
      Map<String, Object> attributes) {
    // Reject any query-string token/ticket attempt to keep credentials out of URLs and logs.
    if (request.getURI().getRawQuery() != null && !request.getURI().getRawQuery().isBlank()) {
      response.setStatusCode(HttpStatus.UNAUTHORIZED);
      return false;
    }

    String deviceId = extractDeviceId(request.getURI().getPath());
    if (!PairingQrCodec.isValidDeviceId(deviceId)) {
      response.setStatusCode(HttpStatus.BAD_REQUEST);
      return false;
    }

    String rawTicket = extractTicketFromSubprotocols(request.getHeaders().get(PROTOCOL_HEADER));
    if (rawTicket == null) {
      response.setStatusCode(HttpStatus.UNAUTHORIZED);
      return false;
    }

    Optional<WsTicketRecord> consumed = pairingService.consumeWsTicketForHandshake(deviceId, rawTicket);
    if (consumed.isEmpty()) {
      LOG.warn("Rejected device WebSocket handshake: deviceId={}", deviceId);
      response.setStatusCode(HttpStatus.UNAUTHORIZED);
      return false;
    }

    WsTicketRecord ticket = consumed.get();
    attributes.put(ATTR_DEVICE_ID, ticket.deviceId());
    attributes.put(ATTR_BINDING_EPOCH, ticket.bindingEpoch());
    attributes.put(ATTR_SESSION_ID, ticket.sessionId());
    attributes.put(ATTR_CONNECTION_ID, UUID.randomUUID());
    return true;
  }

  @Override
  public void afterHandshake(
      ServerHttpRequest request,
      ServerHttpResponse response,
      WebSocketHandler wsHandler,
      Exception exception) {}

  static String extractDeviceId(String path) {
    if (path == null || !path.startsWith("/ws/device/")) return null;
    String rest = path.substring("/ws/device/".length());
    if (rest.isEmpty() || rest.contains("/")) return null;
    return rest;
  }

  static String extractTicketFromSubprotocols(List<String> headerValues) {
    if (headerValues == null || headerValues.isEmpty()) return null;
    for (String header : headerValues) {
      if (header == null) continue;
      for (String rawPart : header.split(",")) {
        String part = rawPart.trim();
        if (part.startsWith(TICKET_PREFIX) && part.length() > TICKET_PREFIX.length()) {
          return part.substring(TICKET_PREFIX.length());
        }
      }
    }
    return null;
  }
}
