package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

public interface DeviceBindingMapper extends BaseMapper<DeviceBindingPo> {
  @Select("""
      select coalesce(max(binding_epoch), 0)
      from device_binding
      where device_id = #{deviceId}
      """)
  long findMaxBindingEpoch(@Param("deviceId") String deviceId);

  @Update("""
      update device_binding
      set unbound_by = #{unboundBy},
          unbound_at = greatest(bound_at, #{unboundAt})
      where id = #{bindingId} and unbound_at is null
      """)
  int closeActiveBinding(
      @Param("bindingId") UUID bindingId,
      @Param("unboundBy") UUID unboundBy,
      @Param("unboundAt") Instant unboundAt);
}
