package io.github.jingxuhuan.medbox.testsupport;

import java.util.Map;

/** Converts placeholders in test-owned SQL to MyBatis parameter bindings. Never registered in production. */
public final class FixtureSqlProvider {
  private FixtureSqlProvider() {}
  public static String statement(Map<String, Object> parameters) {
    String sql = (String) parameters.get("sql");
    Object[] args = (Object[]) parameters.get("args");
    var result = new StringBuilder();
    int count = 0;
    for (int i = 0; i < sql.length(); i++) {
      char ch = sql.charAt(i);
      if (ch == '?') result.append("#{args[").append(count++).append("]}");
      else result.append(ch);
    }
    if (count != args.length) throw new IllegalArgumentException("Fixture parameter count mismatch");
    return result.toString();
  }
}
