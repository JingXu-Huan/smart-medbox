package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

public interface DeviceMapper extends BaseMapper<DevicePo> {
  @Update("""
      update device
      set patient_id = #{patientId},
          binding_epoch = #{bindingEpoch},
          applied_plan_version = null,
          device_kind = coalesce(device_kind, #{deviceKind}),
          device_model = coalesce(#{deviceModel}, device_model),
          device_fingerprint = coalesce(#{deviceFingerprint}, device_fingerprint)
      where id = #{deviceId}
      """)
  int updateBindingPointerClearApplied(
      @Param("deviceId") String deviceId,
      @Param("patientId") UUID patientId,
      @Param("bindingEpoch") long bindingEpoch,
      @Param("deviceKind") String deviceKind,
      @Param("deviceModel") String deviceModel,
      @Param("deviceFingerprint") String deviceFingerprint);

  @Update("""
      update device
      set patient_id = #{patientId},
          binding_epoch = #{bindingEpoch},
          device_kind = coalesce(device_kind, #{deviceKind}),
          device_model = coalesce(#{deviceModel}, device_model),
          device_fingerprint = coalesce(#{deviceFingerprint}, device_fingerprint)
      where id = #{deviceId}
      """)
  int updateBindingPointerKeepApplied(
      @Param("deviceId") String deviceId,
      @Param("patientId") UUID patientId,
      @Param("bindingEpoch") long bindingEpoch,
      @Param("deviceKind") String deviceKind,
      @Param("deviceModel") String deviceModel,
      @Param("deviceFingerprint") String deviceFingerprint);
}
