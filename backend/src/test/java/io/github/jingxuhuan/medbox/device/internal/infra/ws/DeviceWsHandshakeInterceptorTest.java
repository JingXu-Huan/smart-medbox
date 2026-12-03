package io.github.jingxuhuan.medbox.device.internal.infra.ws;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingService;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import java.net.URI;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;

class DeviceWsHandshakeInterceptorTest {
  @Test
  void acceptsSingleUseTicketFromSubprotocolAndRejectsQueryParams() {
    var pairingService = mock(DevicePairingService.class);
    var interceptor = new DeviceWsHandshakeInterceptor(pairingService);
    var handler = mock(WebSocketHandler.class);

    // Query parameter credentials must always be rejected
    var queryReq = mock(ServerHttpRequest.class);
    var queryRes = mock(ServerHttpResponse.class);
    when(queryReq.getURI()).thenReturn(URI.create("ws://localhost:8080/ws/device/vbox-01?ticket=abc"));
    assertFalse(interceptor.beforeHandshake(queryReq, queryRes, handler, new HashMap<>()));
    verify(queryRes).setStatusCode(HttpStatus.UNAUTHORIZED);

    // Valid subprotocol ticket succeeds and populates attributes
    var req = mock(ServerHttpRequest.class);
    var res = mock(ServerHttpResponse.class);
    var headers = new HttpHeaders();
    headers.put(
        DeviceWsHandshakeInterceptor.PROTOCOL_HEADER,
        List.of("medbox.v1, medbox.ticket.validTicket1234567890"));
    when(req.getURI()).thenReturn(URI.create("ws://localhost:8080/ws/device/vbox-01"));
    when(req.getHeaders()).thenReturn(headers);
    UUID sid = UUID.randomUUID();
    when(pairingService.consumeWsTicketForHandshake("vbox-01", "validTicket1234567890"))
        .thenReturn(
            Optional.of(
                new WsTicketRecord(
                    UUID.randomUUID(),
                    "vbox-01",
                    sid,
                    2L,
                    Instant.now(),
                    Instant.now().plusSeconds(30),
                    Instant.now())));

    var attrs = new HashMap<String, Object>();
    assertTrue(interceptor.beforeHandshake(req, res, handler, attrs));
    assertEquals("vbox-01", attrs.get(DeviceWsHandshakeInterceptor.ATTR_DEVICE_ID));
    assertEquals(2L, attrs.get(DeviceWsHandshakeInterceptor.ATTR_BINDING_EPOCH));
    assertEquals(sid, attrs.get(DeviceWsHandshakeInterceptor.ATTR_SESSION_ID));
    assertNotNull(attrs.get(DeviceWsHandshakeInterceptor.ATTR_CONNECTION_ID));
  }
}
