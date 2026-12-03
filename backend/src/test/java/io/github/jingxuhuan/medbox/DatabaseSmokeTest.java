package io.github.jingxuhuan.medbox;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

/** The CI PostgreSQL service exercises actual Flyway startup, without local DB setup. */
@SpringBootTest
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class DatabaseSmokeTest {
  @Autowired JdbcTemplate jdbc;

  @Test
  void databaseMigrationHasBeenApplied() {
    assertEquals(
        2,
        jdbc.queryForObject(
            "select count(*) from flyway_schema_history where success = true and version in ('1',"
                + " '2')",
            Integer.class));
  }
}
