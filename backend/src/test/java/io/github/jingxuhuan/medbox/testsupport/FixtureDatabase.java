package io.github.jingxuhuan.medbox.testsupport;

import java.time.Instant;

/** Test fixtures only: SQL text is owned by the test source and never comes from application input. */
public final class FixtureDatabase {
  private final FixtureMapper mapper;
  FixtureDatabase(FixtureMapper mapper) { this.mapper = mapper; }
  public int update(String sql, Object... args) { return mapper.update(sql, args); }
  public void execute(String sql) { mapper.update(sql, new Object[0]); }
  public <T> T queryForObject(String sql, Class<T> type, Object... args) {
    Object result;
    if (type == Integer.class) result = mapper.integer(sql, args);
    else if (type == Long.class) result = mapper.longValue(sql, args);
    else if (type == String.class) result = mapper.string(sql, args);
    else if (type == Instant.class) result = mapper.instant(sql, args);
    else throw new IllegalArgumentException("Unsupported fixture query result type");
    return type.cast(result);
  }
}
