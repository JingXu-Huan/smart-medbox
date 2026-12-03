package io.github.jingxuhuan.medbox;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/** Exercises component discovery, module contracts, HTTP mapping, and security without a database. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "medbox.agent.enabled=false")
@ActiveProfiles("local")
class ModuleWiringTest {
  private static final ParameterizedTypeReference<Map<String, Object>> JSON_OBJECT =
      new ParameterizedTypeReference<>() {};

  @LocalServerPort int port;

  @Test
  void servesProjectMetadataThroughModuleContracts() {
    var response = client().get().uri("/api/v1/project").retrieve().body(JSON_OBJECT);

    assertEquals(
        Map.of(
            "name", "smart-medbox",
            "stage", "scaffold",
            "businessReady", false,
            "database", "PostgreSQL",
            "protocol", "MQTT 5.0",
            "topics",
                List.of(
                    "medbox/{id}/cmd/plan",
                    "medbox/{id}/cmd/remind",
                    "medbox/{id}/event/ack",
                    "medbox/{id}/event/intake",
                    "medbox/{id}/event/device",
                    "medbox/{id}/state/online")),
        response);
  }

  @Test
  void mqttAccessRemainsFailClosed() {
    for (String path : List.of("/internal/mqtt/authn", "/internal/mqtt/authz")) {
      var response = client().post().uri(path).retrieve().body(JSON_OBJECT);

      assertEquals(Map.of("result", "deny"), response);
    }
  }

  private RestClient client() {
    return RestClient.create("http://localhost:" + port);
  }

  @Test
  void localProfileDoesNotExposeDatabaseAuthentication() {
    var error = assertThrows(RestClientResponseException.class, () -> client().post()
        .uri("/api/v1/auth/login/password")
        .body(Map.of("username", "synthetic", "password", "synthetic-test-only"))
        .retrieve().toBodilessEntity());
    assertTrue(error.getStatusCode().is4xxClientError());
  }

  @Test
  void disabledLocalAgentReturnsAnExplicitErrorWithoutEchoingInput() {
    String source = "synthetic private source";
    var error = assertThrows(RestClientResponseException.class, () -> client().post()
        .uri("/api/v1/agent/medication-plans/extract")
        .body(Map.of("sourceText", source, "timezone", "Asia/Shanghai"))
        .retrieve().toBodilessEntity());
    assertEquals(503, error.getStatusCode().value());
    assertTrue(error.getResponseBodyAsString().contains("AGENT_DISABLED"));
    assertTrue(error.getResponseBodyAsString().contains("traceId"));
    assertFalse(error.getResponseBodyAsString().contains(source));
  }

  @Test
  void callerCannotSupplyAnAuthorizationOrApprovalAssertion() {
    var error = assertThrows(RestClientResponseException.class, () -> client().post()
        .uri("/api/v1/agent/medication-plans/extract")
        .body(Map.of("sourceText", "synthetic source", "timezone", "Asia/Shanghai",
            "actorId", "forged-actor", "approved", true))
        .retrieve().toBodilessEntity());
    assertEquals(400, error.getStatusCode().value());
    assertTrue(error.getResponseBodyAsString().contains("INVALID_INPUT"));
  }
}
