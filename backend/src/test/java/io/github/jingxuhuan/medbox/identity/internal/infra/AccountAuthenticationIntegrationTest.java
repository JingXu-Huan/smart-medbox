package io.github.jingxuhuan.medbox.identity.internal.infra;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.LoginSession;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabase;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabaseConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/** Uses the CI PostgreSQL service and the real HTTP/security/transaction stack. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(FixtureDatabaseConfiguration.class)
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class AccountAuthenticationIntegrationTest {
  private static final String PASSWORD = "synthetic-test-only";
  @Autowired FixtureDatabase fixtures;
  @Autowired PasswordEncoder passwords;
  @LocalServerPort int port;
  private UUID userId;
  private String username;

  @BeforeEach
  void provisionSyntheticCredential() {
    userId = UUID.randomUUID();
    username = "user-" + userId;
    fixtures.update("insert into app_user (id, display_name) values (?, 'Synthetic test user')", userId);
    fixtures.update("""
        insert into user_login_identifier (id, user_id, kind, normalized_value)
        values (?, ?, 'USERNAME', ?)
        """, UUID.randomUUID(), userId, username);
    fixtures.update("insert into user_password_credential (user_id, password_hash) values (?, ?)",
        userId, passwords.encode(PASSWORD));
  }

  @AfterEach
  void removeOnlyThisTestsSyntheticData() {
    if (userId == null) return;
    fixtures.update("delete from auth_session where user_id = ?", userId);
    fixtures.update("delete from user_password_credential where user_id = ?", userId);
    fixtures.update("delete from user_login_identifier where user_id = ?", userId);
    fixtures.update("delete from app_user where id = ?", userId);
  }

  @Test
  void loginStoresOnlyDigestAndAuthenticatedRequestsUseTrustedActor() throws Exception {
    LoginSession session = login(" " + username.toUpperCase(Locale.ROOT) + " ", PASSWORD);

    assertEquals(userId, session.actorId());
    assertEquals("Bearer", session.tokenType());
    assertTrue(session.accessToken().matches("[A-Za-z0-9_-]{43}"));
    String expectedDigest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
        .digest(session.accessToken().getBytes(StandardCharsets.US_ASCII)));
    assertEquals(expectedDigest, fixtures.queryForObject(
        "select token_digest from auth_session where user_id = ?", String.class, userId));
    assertEquals(43200L, fixtures.queryForObject("""
        select extract(epoch from (expires_at - created_at))::bigint
        from auth_session where user_id = ?
        """, Long.class, userId));
    assertNotNull(fixtures.queryForObject("select last_login_at from app_user where id = ?",
        java.time.Instant.class, userId));

    var response = client().get().uri("/api/v1/auth/me")
        .header("Authorization", "Bearer " + session.accessToken()).retrieve()
        .toEntity(AuthenticatedActor.class);
    assertEquals(userId, response.getBody().actorId());
    assertEquals("no-store", response.getHeaders().getCacheControl());
  }

  @Test
  void failedCountersCommitAndLockCanExpireWithoutExtendingDuringLock() {
    for (int attempt = 1; attempt <= 5; attempt++) {
      assertLoginRejected(username, "wrong");
      assertEquals(attempt, failedAttempts());
    }
    var lockedUntil = fixtures.queryForObject(
        "select locked_until from user_password_credential where user_id = ?",
        java.time.Instant.class, userId);
    assertLoginRejected(username, PASSWORD);
    assertEquals(lockedUntil, fixtures.queryForObject(
        "select locked_until from user_password_credential where user_id = ?",
        java.time.Instant.class, userId));
    assertEquals(0, sessionCount());

    fixtures.update("""
        update user_password_credential set locked_until = now() - interval '1 second'
        where user_id = ?
        """, userId);
    login(username, PASSWORD);
    assertEquals(0, failedAttempts());
    assertEquals(1, sessionCount());
  }

  @Test
  void concurrentFailuresDoNotLoseAttemptUpdates() throws Exception {
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var requests = new ArrayList<Future<?>>();
      for (int attempt = 0; attempt < 5; attempt++) {
        requests.add(executor.submit(() -> assertLoginRejected(username, "wrong")));
      }
      for (var request : requests) request.get();
    }
    assertEquals(5, failedAttempts());
    assertNotNull(fixtures.queryForObject(
        "select locked_until from user_password_credential where user_id = ?",
        java.time.Instant.class, userId));
    assertEquals(0, sessionCount());
  }

  @Test
  void logoutRevokesOnlyCurrentSessionAndAuthVersionInvalidatesRemainingSessions() {
    LoginSession first = login(username, PASSWORD);
    LoginSession second = login(username, PASSWORD);
    var response = client().post().uri("/api/v1/auth/logout")
        .header("Authorization", "Bearer " + first.accessToken()).retrieve().toBodilessEntity();
    assertEquals(204, response.getStatusCode().value());
    assertSessionRejected(first);
    assertEquals(userId, me(second).actorId());

    fixtures.update("update app_user set auth_version = auth_version + 1 where id = ?", userId);
    assertSessionRejected(second);
  }

  @ParameterizedTest
  @ValueSource(strings = {"DISABLED", "ARCHIVED"})
  void inactiveUserCannotLoginOrUseAnExistingSession(String status) {
    LoginSession session = login(username, PASSWORD);
    fixtures.update("""
        update app_user set status = ?,
          archived_at = case when ? = 'ARCHIVED' then now() else null end where id = ?
        """, status, status, userId);

    assertLoginRejected(username, PASSWORD);
    assertSessionRejected(session);
  }

  @Test
  void expiredSessionsAndProfilesWithoutCredentialsAreRejected() {
    LoginSession session = login(username, PASSWORD);
    fixtures.update("""
        update auth_session set created_at = now() - interval '2 hours',
          last_seen_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'
        where user_id = ?
        """, userId);
    assertSessionRejected(session);
    fixtures.update("delete from user_password_credential where user_id = ?", userId);
    assertLoginRejected(username, PASSWORD);
    assertLoginRejected("unknown-" + UUID.randomUUID(), PASSWORD);
  }

  @Test
  void forgedFieldsAndImplicitCredentialsAreRejectedAndOtherRoutesRemainClosed() {
    var forged = assertThrows(RestClientResponseException.class, () -> client().post()
        .uri("/api/v1/auth/login/password").contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("username", username, "password", PASSWORD, "actorId", userId))
        .retrieve().toBodilessEntity());
    assertEquals(400, forged.getStatusCode().value());
    assertTrue(forged.getResponseBodyAsString().contains("INVALID_INPUT"));
    var implicit = assertThrows(RestClientResponseException.class, () -> client().get()
        .uri("/api/v1/auth/me?access_token=" + "a".repeat(43))
        .header("Cookie", "session=" + "a".repeat(43)).retrieve().toBodilessEntity());
    assertEquals(401, implicit.getStatusCode().value());
    assertThrows(RestClientResponseException.class, () -> client().post()
        .uri("/api/v1/auth/unimplemented").retrieve().toBodilessEntity());
    assertEquals(0, sessionCount());
  }

  private LoginSession login(String identifier, String password) {
    return client().post().uri("/api/v1/auth/login/password").contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("username", identifier, "password", password))
        .retrieve().body(LoginSession.class);
  }

  private void assertLoginRejected(String identifier, String password) {
    var error = assertThrows(RestClientResponseException.class, () -> login(identifier, password));
    assertEquals(401, error.getStatusCode().value());
    assertTrue(error.getResponseBodyAsString().contains("INVALID_CREDENTIALS"));
    assertTrue(error.getResponseBodyAsString().contains("traceId"));
    assertFalse(error.getResponseBodyAsString().contains(password));
  }

  private AuthenticatedActor me(LoginSession session) {
    return client().get().uri("/api/v1/auth/me").header("Authorization", "Bearer " + session.accessToken())
        .retrieve().body(AuthenticatedActor.class);
  }

  private void assertSessionRejected(LoginSession session) {
    var error = assertThrows(RestClientResponseException.class, () -> me(session));
    assertEquals(401, error.getStatusCode().value());
    assertTrue(error.getResponseBodyAsString().contains("INVALID_SESSION"));
    assertFalse(error.getResponseBodyAsString().contains(session.accessToken()));
  }

  private int failedAttempts() {
    return fixtures.queryForObject("select failed_login_attempts from user_password_credential where user_id = ?",
        Integer.class, userId);
  }

  private int sessionCount() {
    return fixtures.queryForObject("select count(*) from auth_session where user_id = ?", Integer.class, userId);
  }

  private RestClient client() {
    return RestClient.create("http://localhost:" + port);
  }
}
