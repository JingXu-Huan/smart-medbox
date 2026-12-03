package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface DeviceWsTicketMapper extends BaseMapper<DeviceWsTicketPo> {
  @Select("""
      update device_ws_ticket
      set consumed_at = greatest(created_at, #{now})
      where device_id = #{deviceId}
        and ticket_digest = #{ticketDigest}
        and consumed_at is null
        and expires_at > #{now}
      returning id, device_id, session_id, binding_epoch, created_at, expires_at, consumed_at
      """)
  DeviceWsTicketPo consume(
      @Param("deviceId") String deviceId,
      @Param("ticketDigest") String ticketDigest,
      @Param("now") Instant now);
}
