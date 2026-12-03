package io.github.jingxuhuan.medbox;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabase;
import io.github.jingxuhuan.medbox.testsupport.FixtureDatabaseConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** The CI PostgreSQL service exercises actual Flyway startup, without local DB setup. */
@SpringBootTest
@Import(FixtureDatabaseConfiguration.class)
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
@Transactional
class DatabaseSmokeTest {
  @Autowired FixtureDatabase fixtures;
  @Autowired Flyway flyway;

  @Test
  void foundationalMigrationsHaveBeenApplied() {
    assertEquals(
        4,
        fixtures.queryForObject(
            """
            select count(*) from flyway_schema_history
            where success = true and version in ('1', '2', '3', '4')
            """,
            Integer.class));
  }

  @Test
  void businessSchemaHasNoPhysicalForeignKeys() {
    assertEquals(
        0,
        fixtures.queryForObject(
            """
            select count(*)
            from pg_constraint constraint_record
            join pg_namespace namespace on namespace.oid = constraint_record.connamespace
            where constraint_record.contype = 'f'
              and namespace.nspname = current_schema()
            """,
            Integer.class));
  }

  @Test
  void businessSchemaHasNoDatabaseLogTable() {
    assertEquals(
        0,
        fixtures.queryForObject(
            """
            select count(*) from pg_tables
            where schemaname = current_schema() and tablename = 'audit_log'
            """,
            Integer.class));
  }

  @Test
  void patientProfileDoesNotRequireOrProvisionLoginCredentials() {
    UUID userId = insertUser();

    for (String table :
        new String[] {"user_login_identifier", "user_password_credential", "auth_session"}) {
      assertEquals(
          0,
          fixtures.queryForObject(
              "select count(*) from " + table + " where user_id = ?", Integer.class, userId));
    }
  }

  @Test
  void encodedCredentialAndRevokedSessionCanBeStored() {
    UUID userId = insertUser();
    String encoded =
        PasswordEncoderFactories.createDelegatingPasswordEncoder().encode("synthetic-test-only");
    fixtures.update(
        "insert into user_password_credential (user_id, password_hash) values (?, ?)",
        userId,
        encoded);
    insertSession(userId, "a".repeat(64));

    fixtures.update(
        """
        update auth_session set revoked_at = now(), revocation_reason = 'USER_LOGOUT'
        where user_id = ?
        """,
        userId);

    assertEquals(
        1,
        fixtures.queryForObject(
            """
            select count(*) from auth_session
            where user_id = ? and revoked_at is not null and revocation_reason = 'USER_LOGOUT'
            """,
            Integer.class,
            userId));
    assertEquals(
        encoded,
        fixtures.queryForObject(
            "select password_hash from user_password_credential where user_id = ?",
            String.class,
            userId));
  }

  @Test
  void normalizedLoginIdentifierCannotBeSharedByTwoAccounts() {
    UUID first = insertUser();
    UUID second = insertUser();
    insertUsername(first, "synthetic.user");

    assertThrows(
        DataIntegrityViolationException.class, () -> insertUsername(second, "synthetic.user"));
  }

  @Test
  void accountCannotHaveTwoUsernames() {
    UUID userId = insertUser();
    insertUsername(userId, "synthetic.first");

    assertThrows(
        DataIntegrityViolationException.class, () -> insertUsername(userId, "synthetic.second"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"unencoded-test-password", "{noop}unencoded-test-password"})
  void plaintextAndNoopPasswordsAreRejected(String unsafeEncoding) {
    UUID userId = insertUser();

    assertThrows(
        DataIntegrityViolationException.class,
        () ->
            fixtures.update(
                "insert into user_password_credential (user_id, password_hash) values (?, ?)",
                userId,
                unsafeEncoding));
  }

  @Test
  void sessionDigestCannotBeSharedByTwoAccounts() {
    UUID first = insertUser();
    UUID second = insertUser();
    String digest = "b".repeat(64);
    insertSession(first, digest);

    assertThrows(DataIntegrityViolationException.class, () -> insertSession(second, digest));
  }

  @Test
  void sessionMustHavePositiveLifetime() {
    UUID userId = insertUser();

    assertThrows(
        DataIntegrityViolationException.class,
        () ->
            fixtures.update(
                """
                insert into auth_session (id, user_id, token_digest, auth_version, expires_at)
                values (?, ?, ?, 1, now())
                """,
                UUID.randomUUID(),
                userId,
                "c".repeat(64)));
  }

  @Test
  void archivedAccountRequiresArchiveTimestamp() {
    UUID userId = insertUser();

    assertThrows(
        DataIntegrityViolationException.class,
        () -> fixtures.update("update app_user set status = 'ARCHIVED' where id = ?", userId));
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void migrationsPreserveLegacyProfileAndDeviceOwnership() {
    // Only this isolated, randomly named test schema is created and removed.
    String schema = "identity_upgrade_" + UUID.randomUUID().toString().replace("-", "");
    UUID userId = UUID.randomUUID();
    OffsetDateTime createdAt = OffsetDateTime.parse("2025-01-01T00:00:00Z");

    try {
      migrateTestSchema(schema, "2");
      fixtures.update(
          "insert into " + schema + ".app_user (id, display_name, created_at) values (?, ?, ?)",
          userId,
          "Synthetic legacy profile",
          createdAt);
      fixtures.update(
          "insert into " + schema + ".device (id, patient_id) values ('synthetic-upgrade-box', ?)",
          userId);

      migrateTestSchema(schema, "4");

      assertEquals(
          1,
          fixtures.queryForObject(
              """
              select count(*) from %s.app_user
              where id = ? and display_name = 'Synthetic legacy profile'
                and created_at = ? and updated_at = created_at
                and status = 'ACTIVE' and auth_version = 1
                and last_login_at is null and archived_at is null
              """.formatted(schema),
              Integer.class,
              userId,
              createdAt));
      assertEquals(
          1,
          fixtures.queryForObject(
              "select count(*) from " + schema + ".device where patient_id = ? and binding_epoch = 1",
              Integer.class,
              userId));
      for (String table :
          new String[] {"user_login_identifier", "user_password_credential", "auth_session"}) {
        assertEquals(
            0,
            fixtures.queryForObject("select count(*) from " + schema + "." + table, Integer.class));
      }
      assertEquals(
          0,
          fixtures.queryForObject(
              "select count(*) from pg_tables where schemaname = ? and tablename = 'audit_log'",
              Integer.class,
              schema));
    } finally {
      fixtures.execute("drop schema if exists " + schema + " cascade");
    }
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void removingDatabaseLogsRefusesToDiscardExistingRecords() {
    // The migration is tested in a disposable schema, never against deployed log data.
    String schema = "audit_upgrade_" + UUID.randomUUID().toString().replace("-", "");
    UUID actorId = UUID.randomUUID();
    UUID logId = UUID.randomUUID();

    try {
      migrateTestSchema(schema, "3");
      fixtures.update(
          "insert into " + schema + ".app_user (id, display_name) values (?, 'Synthetic actor')",
          actorId);
      fixtures.update(
          """
          insert into %s.audit_log (id, actor_id, action, target_id, source)
          values (?, ?, 'SYNTHETIC_OPERATION', 'synthetic-target', 'TEST')
          """.formatted(schema),
          logId,
          actorId);

      FlywayException failure =
          assertThrows(FlywayException.class, () -> migrateTestSchema(schema, "4"));
      assertTrue(failure.getMessage().contains("LEGACY_AUDIT_LOG_NOT_EMPTY"));

      assertEquals(
          1,
          fixtures.queryForObject(
              "select count(*) from " + schema + ".audit_log where id = ? and actor_id = ?",
              Integer.class,
              logId,
              actorId));
      assertEquals(
          0,
          fixtures.queryForObject(
              "select count(*) from " + schema + ".flyway_schema_history where version = '4' and success",
              Integer.class));
    } finally {
      fixtures.execute("drop schema if exists " + schema + " cascade");
    }
  }

  private void migrateTestSchema(String schema, String target) {
    Flyway.configure()
        .dataSource(Objects.requireNonNull(flyway.getConfiguration().getDataSource()))
        .schemas(schema)
        .defaultSchema(schema)
        .target(target)
        .load()
        .migrate();
  }

  private UUID insertUser() {
    UUID id = UUID.randomUUID();
    fixtures.update("insert into app_user (id, display_name) values (?, 'Synthetic profile')", id);
    return id;
  }

  private void insertUsername(UUID userId, String username) {
    fixtures.update(
        """
        insert into user_login_identifier (id, user_id, kind, normalized_value)
        values (?, ?, 'USERNAME', ?)
        """,
        UUID.randomUUID(),
        userId,
        username);
  }

  private void insertSession(UUID userId, String digest) {
    fixtures.update(
        """
        insert into auth_session (id, user_id, token_digest, auth_version, expires_at)
        values (?, ?, ?, 1, now() + interval '1 day')
        """,
        UUID.randomUUID(),
        userId,
        digest);
  }
}
