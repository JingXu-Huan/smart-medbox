package io.github.jingxuhuan.medbox.identity.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

public interface AuthSessionMapper extends BaseMapper<AuthSessionPo> {
  @Select("""
      update auth_session session
      set last_seen_at = greatest(session.last_seen_at, #{now})
      from app_user account
      where session.token_digest = #{digest}
        and account.id = session.user_id
        and account.status = 'ACTIVE'
        and account.auth_version = session.auth_version
        and session.revoked_at is null
        and session.created_at <= #{now}
        and session.expires_at > #{now}
      returning account.id as actor_id, session.id as session_id, account.display_name
      """)
  AuthenticatedSessionRow authenticateAndTouch(
      @Param("digest") String digest, @Param("now") Instant now);

  @Update("""
      update auth_session
      set revoked_at = greatest(created_at, #{now}),
          revocation_reason = 'LOGOUT'
      where token_digest = #{digest} and revoked_at is null
      """)
  int revokeByDigest(@Param("digest") String digest, @Param("now") Instant now);

  class AuthenticatedSessionRow {
    private UUID actorId;
    private UUID sessionId;
    private String displayName;

    public UUID getActorId() {
      return actorId;
    }

    public void setActorId(UUID actorId) {
      this.actorId = actorId;
    }

    public UUID getSessionId() {
      return sessionId;
    }

    public void setSessionId(UUID sessionId) {
      this.sessionId = sessionId;
    }

    public String getDisplayName() {
      return displayName;
    }

    public void setDisplayName(String displayName) {
      this.displayName = displayName;
    }
  }
}
