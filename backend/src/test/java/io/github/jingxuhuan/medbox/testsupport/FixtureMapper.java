package io.github.jingxuhuan.medbox.testsupport;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.SelectProvider;
import org.apache.ibatis.annotations.UpdateProvider;

/** Test-only access to SQL literals used to seed and inspect isolated synthetic fixtures. */
public interface FixtureMapper extends BaseMapper<FixtureMapper.FixtureRow> {
  @com.baomidou.mybatisplus.annotation.TableName("app_user")
  class FixtureRow { @com.baomidou.mybatisplus.annotation.TableId public java.util.UUID id; }

  @UpdateProvider(type = FixtureSqlProvider.class, method = "statement")
  int update(@Param("sql") String sql, @Param("args") Object[] args);
  @SelectProvider(type = FixtureSqlProvider.class, method = "statement")
  Integer integer(@Param("sql") String sql, @Param("args") Object[] args);
  @SelectProvider(type = FixtureSqlProvider.class, method = "statement")
  Long longValue(@Param("sql") String sql, @Param("args") Object[] args);
  @SelectProvider(type = FixtureSqlProvider.class, method = "statement")
  String string(@Param("sql") String sql, @Param("args") Object[] args);
  @SelectProvider(type = FixtureSqlProvider.class, method = "statement")
  Instant instant(@Param("sql") String sql, @Param("args") Object[] args);
}
