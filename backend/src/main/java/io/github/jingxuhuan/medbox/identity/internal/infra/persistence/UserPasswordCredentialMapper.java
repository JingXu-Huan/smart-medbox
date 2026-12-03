package io.github.jingxuhuan.medbox.identity.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface UserPasswordCredentialMapper extends BaseMapper<UserPasswordCredentialPo> {
  @Select("""
      select credential.user_id,
             credential.password_hash,
             credential.failed_login_attempts,
             credential.locked_until
      from user_password_credential credential
      join user_login_identifier identifier on identifier.user_id = credential.user_id
      where credential.user_id = #{userId}
        and identifier.kind = 'USERNAME'
        and identifier.normalized_value = #{username}
      for update of identifier, credential
      """)
  UserPasswordCredentialPo lockByUserIdAndUsername(
      @Param("userId") UUID userId, @Param("username") String username);
}
