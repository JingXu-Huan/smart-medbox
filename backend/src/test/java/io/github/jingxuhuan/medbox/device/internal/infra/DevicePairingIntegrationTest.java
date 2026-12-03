package io.github.jingxuhuan.medbox.device.internal.infra;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabase;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabaseConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/** Exercises real Flyway V1-V8 migrations, IDN-R16/17 login context, and QR pairing endpoints. */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "medbox.device.jwt.secret=synthetic-integration-jwt-secret-at-least-32-bytes!!")
@Import(FixtureDatabaseConfiguration.class)
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class DevicePairingIntegrationTest {
  private static final String PASSWORD = "synthetic-test-only";
  private static final ParameterizedTypeReference<Map<String, Object>> JSON =
      new ParameterizedTypeReference<>() {};

  @Autowired FixtureDatabase fixtures;
  @Autowired PasswordEncoder passwords;
  @LocalServerPort int port;

  private UUID managerId;
  private UUID patientId;
  private String managerUsername;
  private String deviceId;

  @BeforeEach
  void seedUsersAndGuardianship() {
    managerId = UUID.randomUUID();
    patientId = UUID.randomUUID();
    managerUsername = "mgr-" + managerId.toString().substring(0, 8);
    deviceId = "vbox-" + UUID.randomUUID().toString().substring(0, 8);

    fixtures.update("insert into app_user (id, display_name) values (?, 'Manager User')", managerId);
    fixtures.update("insert into app_user (id, display_name) values (?, 'Ward Patient')", patientId);
    fixtures.update(
        "insert into user_login_identifier (id, user_id, kind, normalized_value) values (?, ?, 'USERNAME', ?)",
        UUID.randomUUID(),
        managerId,
        managerUsername);
    fixtures.update(
        "insert into user_password_credential (user_id, password_hash) values (?, ?)",
        managerId,
        passwords.encode(PASSWORD));
    fixtures.update(
        "insert into user_role_assignment (id, user_id, role_code, granted_by) values (?, ?, 'MANAGER', ?)",
        UUID.randomUUID(),
        managerId,
        managerId);
    fixtures.update(
        "insert into guardianship (id, patient_id, guardian_id, status, granted_at) values (?, ?, ?, 'ACTIVE', now())",
        UUID.randomUUID(),
        patientId,
        managerId);
  }

  @AfterEach
  void cleanup() {
    if (deviceId != null) {
      fixtures.update("delete from device_ws_ticket where device_id = ?", deviceId);
      fixtures.update("delete from device_pairing_session where device_id = ?", deviceId);
      fixtures.update("delete from device_auth_session where device_id = ?", deviceId);
      fixtures.update("delete from device_binding where device_id = ?", deviceId);
      fixtures.update("delete from device where id = ?", deviceId);
    }
    if (managerId != null && patientId != null) {
      fixtures.update("delete from device_binding_confirmation where actor_id = ?", managerId);
      fixtures.update("delete from guardianship where guardian_id = ?", managerId);
      fixtures.update("delete from user_role_assignment where user_id = ?", managerId);
      fixtures.update("delete from auth_session where user_id = ?", managerId);
      fixtures.update("delete from user_password_credential where user_id = ?", managerId);
      fixtures.update("delete from user_login_identifier where user_id = ?", managerId);
      fixtures.update("delete from app_user where id in (?, ?)", managerId, patientId);
    }
  }

  @Test
  void endToEndLoginContextQrPairingConfirmClaimWsTicketAndUnbind() {
    // 1. Login returns IDN-R16/17 context (roles, permissions, patients)
    var login =
        client()
            .post()
            .uri("/api/v1/auth/login/password")
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("username", managerUsername, "password", PASSWORD))
            .retrieve()
            .body(JSON);
    String userToken = (String) login.get("accessToken");
    assertNotNull(userToken);
    assertEquals("Manager User", login.get("displayName"));
    assertTrue(((List<?>) login.get("permissions")).contains("device.bind"));
    assertEquals(2, ((List<?>) login.get("patients")).size());

    // 2. Box creates 180s QR pairing session
    var created =
        client()
            .post()
            .uri("/api/v1/device-pairing/sessions")
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("deviceId", deviceId, "deviceKind", "VIRTUAL", "deviceModel", "MB6-V1"))
            .retrieve()
            .body(JSON);
    String pairingId = (String) created.get("pairingId");
    String qrPayload = (String) created.get("qrPayload");
    String claimToken = (String) created.get("claimToken");

    // 3. Unauthenticated preview must fail with 401
    var unauth =
        assertThrows(
            RestClientResponseException.class,
            () ->
                client()
                    .post()
                    .uri("/api/v1/device-bindings/preview")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("patientId", patientId.toString(), "pairingInput", qrPayload))
                    .retrieve()
                    .toBodilessEntity());
    assertEquals(401, unauth.getStatusCode().value());

    // 4. Query current binding (null before bind), cancel fence, preview & idempotent confirm
    var beforeBind =
        client()
            .get()
            .uri("/api/v1/device-bindings/current?patientId=" + patientId)
            .header("Authorization", "Bearer " + userToken)
            .retrieve()
            .body(JSON);
    assertNull(beforeBind.get("binding"));

    // A legacy device pointer without binding history is not an unbound device.
    fixtures.update(
        "insert into device (id, patient_id, binding_epoch) values (?, ?, 1)",
        deviceId,
        patientId);
    var inconsistent =
        assertThrows(
            RestClientResponseException.class,
            () ->
                client()
                    .get()
                    .uri("/api/v1/device-bindings/current?patientId=" + patientId)
                    .header("Authorization", "Bearer " + userToken)
                    .retrieve()
                    .toBodilessEntity());
    assertEquals(409, inconsistent.getStatusCode().value());
    fixtures.update("delete from device where id = ?", deviceId);

    String fencedKey = UUID.randomUUID().toString();
    var unknownConf =
        client()
            .get()
            .uri("/api/v1/device-bindings/confirmations/" + fencedKey + "?patientId=" + patientId)
            .header("Authorization", "Bearer " + userToken)
            .retrieve()
            .body(JSON);
    assertEquals("UNKNOWN", unknownConf.get("status"));

    var cancelledConf =
        client()
            .post()
            .uri("/api/v1/device-bindings/confirmations/" + fencedKey + "/cancel")
            .header("Authorization", "Bearer " + userToken)
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("patientId", patientId.toString()))
            .retrieve()
            .body(JSON);
    assertEquals("CANCELLED", cancelledConf.get("status"));

    var fencedConfirm =
        assertThrows(
            RestClientResponseException.class,
            () ->
                client()
                    .post()
                    .uri("/api/v1/device-bindings/confirm")
                    .header("Authorization", "Bearer " + userToken)
                    .header("Idempotency-Key", fencedKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(
                        Map.of(
                            "patientId",
                            patientId.toString(),
                            "pairingInput",
                            qrPayload,
                            "confirmRebind",
                            false))
                    .retrieve()
                    .toBodilessEntity());
    assertEquals(409, fencedConfirm.getStatusCode().value());

    var preview =
        client()
            .post()
            .uri("/api/v1/device-bindings/preview")
            .header("Authorization", "Bearer " + userToken)
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("patientId", patientId.toString(), "pairingInput", qrPayload))
            .retrieve()
            .body(JSON);
    assertEquals("NONE", preview.get("conflictType"));

    String idemKey = UUID.randomUUID().toString();
    var confirmed =
        client()
            .post()
            .uri("/api/v1/device-bindings/confirm")
            .header("Authorization", "Bearer " + userToken)
            .header("Idempotency-Key", idemKey)
            .contentType(MediaType.APPLICATION_JSON)
            .body(
                Map.of(
                    "patientId",
                    patientId.toString(),
                    "pairingInput",
                    qrPayload,
                    "confirmRebind",
                    false))
            .retrieve()
            .body(JSON);
    assertEquals(1, ((Number) confirmed.get("bindingEpoch")).intValue());

    var confStatus =
        client()
            .get()
            .uri("/api/v1/device-bindings/confirmations/" + idemKey + "?patientId=" + patientId)
            .header("Authorization", "Bearer " + userToken)
            .retrieve()
            .body(JSON);
    assertEquals("SUCCEEDED", confStatus.get("status"));
    assertNotNull(confStatus.get("binding"));

    // Reproduce a successful V8 confirmation with no corresponding V9 row.
    fixtures.update(
        "delete from device_binding_confirmation where actor_id = ? and idempotency_key = ?",
        managerId,
        idemKey);
    var legacyStatus =
        client()
            .get()
            .uri("/api/v1/device-bindings/confirmations/" + idemKey + "?patientId=" + patientId)
            .header("Authorization", "Bearer " + userToken)
            .retrieve()
            .body(JSON);
    assertEquals("SUCCEEDED", legacyStatus.get("status"));
    assertEquals(confirmed.get("bindingId"), ((Map<?, ?>) legacyStatus.get("binding")).get("bindingId"));
    assertEquals(confirmed.get("deviceId"), ((Map<?, ?>) legacyStatus.get("binding")).get("deviceId"));
    var legacyCancel =
        client()
            .post()
            .uri("/api/v1/device-bindings/confirmations/" + idemKey + "/cancel")
            .header("Authorization", "Bearer " + userToken)
            .contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("patientId", patientId.toString()))
            .retrieve()
            .body(JSON);
    assertEquals("SUCCEEDED", legacyCancel.get("status"));
    assertEquals(confirmed.get("bindingId"), ((Map<?, ?>) legacyCancel.get("binding")).get("bindingId"));
    assertEquals(confirmed.get("deviceId"), ((Map<?, ?>) legacyCancel.get("binding")).get("deviceId"));

    var currentAfterBind =
        client()
            .get()
            .uri("/api/v1/device-bindings/current?patientId=" + patientId)
            .header("Authorization", "Bearer " + userToken)
            .retrieve()
            .body(JSON);
    assertNotNull(currentAfterBind.get("binding"));

    // 5. Device claims JWT (and can serially retry on lost response), gets WS ticket & refreshes
    var claimed =
        client()
            .post()
            .uri("/api/v1/device-pairing/sessions/" + pairingId + "/claim")
            .header("X-Pairing-Claim", claimToken)
            .retrieve()
            .body(JSON);
    String deviceJwt = (String) claimed.get("accessToken");
    assertNotNull(deviceJwt);

    var ticket =
        client()
            .post()
            .uri("/api/v1/device/ws-ticket")
            .header("Authorization", "Bearer " + deviceJwt)
            .retrieve()
            .body(JSON);
    assertNotNull(ticket.get("ticket"));

    var refreshed =
        client()
            .post()
            .uri("/api/v1/device/token/refresh")
            .header("Authorization", "Bearer " + deviceJwt)
            .retrieve()
            .body(JSON);
    assertNotNull(refreshed.get("accessToken"));

    // 6. Unbind revokes active device session immediately
    client()
        .post()
        .uri("/api/v1/device-bindings/" + deviceId + "/unbind")
        .header("Authorization", "Bearer " + userToken)
        .retrieve()
        .toBodilessEntity();

    var revokedTicket =
        assertThrows(
            RestClientResponseException.class,
            () ->
                client()
                    .post()
                    .uri("/api/v1/device/ws-ticket")
                    .header("Authorization", "Bearer " + deviceJwt)
                    .retrieve()
                    .toBodilessEntity());
    assertEquals(401, revokedTicket.getStatusCode().value());
  }

  private RestClient client() {
    return RestClient.create("http://localhost:" + port);
  }
}
