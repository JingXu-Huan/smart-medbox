package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

public interface DeviceAuthSessionMapper extends BaseMapper<DeviceAuthSessionPo> {
  @Update("""
      update device_auth_session
      set revoked_at = greatest(created_at, #{revokedAt}),
          revoked_by = #{revokedBy},
          revocation_reason = #{reason}
      where device_id = #{deviceId} and revoked_at is null
      """)
  int revokeActiveByDevice(
      @Param("deviceId") String deviceId,
      @Param("revokedBy") UUID revokedBy,
      @Param("revokedAt") Instant revokedAt,
      @Param("reason") String reason);
}
