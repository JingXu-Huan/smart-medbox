package io.github.jingxuhuan.medbox.bootstrap.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Types;
import java.util.UUID;
import org.apache.ibatis.type.JdbcType;
import org.junit.jupiter.api.Test;

class PostgresUuidTypeHandlerTest {
  private final PostgresUuidTypeHandler handler = new PostgresUuidTypeHandler();

  @Test
  void setsNullUuidWithSqlOtherTypeAndNonNullAsObject() throws Exception {
    PreparedStatement ps = mock(PreparedStatement.class);
    UUID id = UUID.randomUUID();

    handler.setParameter(ps, 1, null, null);
    handler.setParameter(ps, 2, id, JdbcType.OTHER);

    verify(ps).setNull(1, Types.OTHER);
    verify(ps).setObject(2, id);
  }

  @Test
  void readsUuidFromNativeUuidStringOrNull() throws Exception {
    ResultSet rs = mock(ResultSet.class);
    UUID id = UUID.randomUUID();
    when(rs.getObject("id")).thenReturn(id);
    when(rs.getObject("str_id")).thenReturn(id.toString());
    when(rs.getObject("null_id")).thenReturn(null);

    assertEquals(id, handler.getNullableResult(rs, "id"));
    assertEquals(id, handler.getNullableResult(rs, "str_id"));
    assertNull(handler.getNullableResult(rs, "null_id"));
  }
}
