package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

public interface DevicePairingSessionMapper extends BaseMapper<DevicePairingSessionPo> {
  @Update("""
      update device_pairing_session
      set status = 'CONFIRMED',
          target_patient_id = #{targetPatientId},
          confirmed_by = #{confirmedBy},
          confirm_idempotency_key = #{confirmIdempotencyKey},
          confirmed_binding_id = #{confirmedBindingId},
          confirmed_epoch = #{confirmedEpoch},
          confirmed_at = greatest(created_at, #{confirmedAt}),
          claim_expires_at = greatest(greatest(created_at, #{confirmedAt}) + interval '1 second', #{claimExpiresAt})
      where id = #{pairingId} and status = 'PENDING'
      """)
  int markConfirmed(
      @Param("pairingId") UUID pairingId,
      @Param("targetPatientId") UUID targetPatientId,
      @Param("confirmedBy") UUID confirmedBy,
      @Param("confirmIdempotencyKey") String confirmIdempotencyKey,
      @Param("confirmedBindingId") UUID confirmedBindingId,
      @Param("confirmedEpoch") long confirmedEpoch,
      @Param("confirmedAt") Instant confirmedAt,
      @Param("claimExpiresAt") Instant claimExpiresAt);

  @Update("""
      update device_pairing_session
      set status = 'CLAIMED',
          claimed_session_id = #{claimedSessionId},
          claimed_at = coalesce(claimed_at, greatest(confirmed_at, #{claimedAt}))
      where id = #{pairingId} and status in ('CONFIRMED', 'CLAIMED')
      """)
  int markClaimed(
      @Param("pairingId") UUID pairingId,
      @Param("claimedSessionId") UUID claimedSessionId,
      @Param("claimedAt") Instant claimedAt);
}
