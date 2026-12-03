package io.github.jingxuhuan.medbox.device.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.UUID;
import org.apache.ibatis.annotations.*;

public interface DeviceManagementMapper extends BaseMapper<DeviceManagementMapper.ReminderRow> {
  @com.baomidou.mybatisplus.annotation.TableName("device_reminder_preference")
  class ReminderRow { @com.baomidou.mybatisplus.annotation.TableId public UUID patientId; public long revision; public boolean lightReminder; public boolean soundReminder; }
  @Select("SELECT revision, light_reminder, sound_reminder FROM device_reminder_preference WHERE patient_id = #{patientId}")
  ReminderRow reminders(@Param("patientId") UUID patientId);
  @Insert("""
      INSERT INTO device_reminder_preference(patient_id, revision, light_reminder, sound_reminder, actor_id, source, updated_at)
      VALUES (#{patientId}, 1, #{light}, #{sound}, #{actorId}, 'MANAGEMENT', #{now}) ON CONFLICT (patient_id) DO NOTHING
      """)
  int insertReminder(@Param("patientId") UUID patientId, @Param("actorId") UUID actorId,
      @Param("light") boolean light, @Param("sound") boolean sound, @Param("now") Instant now);
  @Update("""
      UPDATE device_reminder_preference SET revision = revision + 1, light_reminder = #{light}, sound_reminder = #{sound},
      actor_id = #{actorId}, source = 'MANAGEMENT', updated_at = #{now} WHERE patient_id = #{patientId} AND revision = #{expected}
      """)
  int updateReminder(@Param("patientId") UUID patientId, @Param("actorId") UUID actorId, @Param("expected") long expected,
      @Param("light") boolean light, @Param("sound") boolean sound, @Param("now") Instant now);
  @Insert("""
      INSERT INTO message_outbox(id, device_id, message_type, payload, expires_at, next_attempt_at)
      VALUES (#{id}, #{deviceId}, 'PLAN_COMMAND', CAST(#{payload} AS jsonb), #{expiresAt}, #{now})
      """)
  int enqueue(@Param("id") UUID id, @Param("deviceId") String deviceId, @Param("payload") String payload,
      @Param("expiresAt") Instant expiresAt, @Param("now") Instant now);
}
