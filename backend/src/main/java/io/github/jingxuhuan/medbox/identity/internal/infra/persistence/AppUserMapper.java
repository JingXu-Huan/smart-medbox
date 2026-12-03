package io.github.jingxuhuan.medbox.identity.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface AppUserMapper extends BaseMapper<AppUserPo> {
  @Select("""
      select id, display_name, status, auth_version
      from app_user
      where id = #{id}
      for update
      """)
  AppUserPo lockById(@Param("id") UUID id);
}
