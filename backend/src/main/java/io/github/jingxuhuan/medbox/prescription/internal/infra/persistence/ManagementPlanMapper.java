package io.github.jingxuhuan.medbox.prescription.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans.ScheduledTask;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.apache.ibatis.annotations.*;

public interface ManagementPlanMapper extends BaseMapper<ManagementPlanMapper.ScheduleRow> {
  @com.baomidou.mybatisplus.annotation.TableName("management_schedule")
  class ScheduleRow { public UUID id; @com.baomidou.mybatisplus.annotation.TableId public UUID patientId; public String timezone; public long revision; public Long publishedRevision; }
  class RequestRow { public UUID patientId; public String fingerprint; public String result; }
  class TaskRow { public UUID taskId; public UUID planId; public UUID medicationId; public int slot; public String medicineName; public BigDecimal quantity; public String unit; public Instant scheduledAt; public Instant windowEnd; }

  @Select("SELECT id, patient_id, timezone, revision, published_revision FROM management_schedule WHERE patient_id = #{patientId}")
  ScheduleRow schedule(@Param("patientId") UUID patientId);
  @Select("SELECT id, patient_id, timezone, revision, published_revision FROM management_schedule WHERE patient_id = #{patientId} FOR UPDATE")
  ScheduleRow lockSchedule(@Param("patientId") UUID patientId);
  @Insert("INSERT INTO management_schedule(patient_id, id, timezone) VALUES (#{patientId}, #{id}, #{timezone}) ON CONFLICT (patient_id) DO NOTHING")
  int insertSchedule(@Param("patientId") UUID patientId, @Param("id") UUID id, @Param("timezone") String timezone);
  @Select("""
      SELECT content::text FROM (SELECT DISTINCT ON (plan_id) plan_id, content, created_at
      FROM management_plan_revision WHERE patient_id = #{patientId} ORDER BY plan_id, revision DESC)
      current_plans ORDER BY created_at DESC, plan_id
      """)
  List<String> plans(@Param("patientId") UUID patientId);
  @Insert("""
      INSERT INTO management_plan_revision(plan_id, revision, patient_id, actor_id, source, content, created_at)
      VALUES (#{id}, #{revision}, #{patientId}, #{actorId}, 'MANAGEMENT_REVIEWED', CAST(#{content} AS jsonb), #{now})
      """)
  int append(@Param("id") UUID id, @Param("revision") long revision, @Param("patientId") UUID patientId,
      @Param("actorId") UUID actorId, @Param("content") String content, @Param("now") Instant now);
  @Update("""
      UPDATE management_schedule SET revision = #{revision}, published_revision = CASE WHEN #{published}
      THEN #{revision} ELSE published_revision END WHERE patient_id = #{patientId}
      """)
  int advance(@Param("patientId") UUID patientId, @Param("revision") long revision, @Param("published") boolean published);
  @Select("SELECT patient_id, fingerprint, result::text AS result FROM management_plan_request WHERE actor_id = #{actorId} AND request_key = #{key}")
  RequestRow request(@Param("actorId") UUID actorId, @Param("key") String key);
  @Insert("""
      INSERT INTO management_plan_request(actor_id, request_key, patient_id, fingerprint, result, created_at)
      VALUES (#{actorId}, #{key}, #{patientId}, #{fingerprint}, CAST(#{result} AS jsonb), #{now})
      """)
  int saveRequest(@Param("actorId") UUID actorId, @Param("patientId") UUID patientId, @Param("key") String key,
      @Param("fingerprint") String fingerprint, @Param("result") String result, @Param("now") Instant now);
  @Select("SELECT coalesce(max(version), 0) FROM plan_version WHERE device_id = #{deviceId} AND binding_epoch = #{epoch}")
  long latestVersion(@Param("deviceId") String deviceId, @Param("epoch") long epoch);
  @Insert("""
      INSERT INTO plan_version(id, device_id, patient_id, binding_epoch, version, status, timezone,
      snapshot, effective_at, valid_until, created_at, schedule_id, actor_id, source)
      VALUES (#{id}, #{deviceId}, #{patientId}, #{epoch}, #{version}, 'PUBLISHED', #{timezone}, CAST(#{snapshot} AS jsonb),
      #{effectiveAt}, #{validUntil}, #{now}, #{scheduleId}, #{actorId}, 'MANAGEMENT_REVIEWED')
      """)
  int savePublication(@Param("id") UUID id, @Param("patientId") UUID patientId, @Param("actorId") UUID actorId,
      @Param("deviceId") String deviceId, @Param("epoch") long epoch, @Param("version") long version,
      @Param("timezone") String timezone, @Param("snapshot") String snapshot, @Param("effectiveAt") Instant effectiveAt,
      @Param("validUntil") Instant validUntil, @Param("now") Instant now, @Param("scheduleId") UUID scheduleId);
  @Insert("""
      <script>
      INSERT INTO plan_task(version_id, task_id, patient_id, plan_id, medication_id, slot, medicine_name,
      quantity, unit, scheduled_at, window_end) VALUES
      <foreach collection="tasks" item="task" separator=",">
        (#{versionId}, #{task.taskId}, #{patientId}, #{task.planId}, #{task.medicationId}, #{task.slot},
        #{task.medicineName}, CAST(#{task.quantity} AS numeric), #{task.unit}, #{task.scheduledAt}, #{task.windowEnd})
      </foreach>
      </script>
      """)
  int saveTasks(@Param("versionId") UUID versionId, @Param("patientId") UUID patientId, @Param("tasks") List<ScheduledTask> tasks);
  @Select("""
      WITH versions AS (SELECT id, patient_id, version, effective_at,
      lead(effective_at) OVER (PARTITION BY device_id, binding_epoch ORDER BY version) AS next_effective
      FROM plan_version WHERE patient_id = #{patientId} AND status = 'PUBLISHED')
      SELECT DISTINCT ON (t.task_id) t.task_id, t.plan_id, t.medication_id, t.slot, t.medicine_name,
      t.quantity, t.unit, t.scheduled_at, t.window_end FROM plan_task t JOIN versions v ON v.id = t.version_id
      WHERE t.patient_id = #{patientId} AND t.scheduled_at >= #{from} AND t.scheduled_at < #{until}
      AND t.scheduled_at >= v.effective_at AND (v.next_effective IS NULL OR t.scheduled_at < v.next_effective)
      ORDER BY t.task_id, v.version DESC
      """)
  List<TaskRow> tasks(@Param("patientId") UUID patientId, @Param("from") Instant from, @Param("until") Instant until);
}
