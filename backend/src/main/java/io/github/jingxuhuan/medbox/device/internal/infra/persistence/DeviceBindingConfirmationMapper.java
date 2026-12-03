package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

public interface DeviceBindingConfirmationMapper extends BaseMapper<DeviceBindingConfirmationPo> {
  @Insert("""
      insert into device_binding_confirmation
        (id, actor_id, idempotency_key, patient_id, request_fingerprint, status, created_at, updated_at)
      values (#{id}, #{actorId}, #{idempotencyKey}, #{patientId}, #{requestFingerprint}, 'PENDING', #{now}, #{now})
      on conflict (actor_id, idempotency_key) do nothing
      """)
  int tryInsertPending(
      @Param("id") UUID id,
      @Param("actorId") UUID actorId,
      @Param("idempotencyKey") String idempotencyKey,
      @Param("patientId") UUID patientId,
      @Param("requestFingerprint") String requestFingerprint,
      @Param("now") Instant now);

  @Insert("""
      insert into device_binding_confirmation
        (id, actor_id, idempotency_key, patient_id, status, created_at, updated_at)
      values (#{id}, #{actorId}, #{idempotencyKey}, #{patientId}, 'CANCELLED', #{now}, #{now})
      on conflict (actor_id, idempotency_key) do nothing
      """)
  int tryInsertCancelled(
      @Param("id") UUID id,
      @Param("actorId") UUID actorId,
      @Param("idempotencyKey") String idempotencyKey,
      @Param("patientId") UUID patientId,
      @Param("now") Instant now);

  @Update("""
      update device_binding_confirmation
      set status = 'SUCCEEDED',
          binding_id = #{bindingId},
          device_id = #{deviceId},
          binding_epoch = #{bindingEpoch},
          bound_at = #{boundAt},
          rejection_code = null,
          updated_at = greatest(created_at, #{now})
      where id = #{confirmationId} and status = 'PENDING'
      """)
  int markSucceeded(
      @Param("confirmationId") UUID confirmationId,
      @Param("bindingId") UUID bindingId,
      @Param("deviceId") String deviceId,
      @Param("bindingEpoch") long bindingEpoch,
      @Param("boundAt") Instant boundAt,
      @Param("now") Instant now);
}
