package io.github.jingxuhuan.medbox.event.internal.infra.persistence;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.apache.ibatis.annotations.*;

public interface FollowUpMapper extends BaseMapper<FollowUpMapper.IssueRow> {
  @com.baomidou.mybatisplus.annotation.TableName("follow_up_issue")
  class IssueRow { @com.baomidou.mybatisplus.annotation.TableId public UUID id; public long revision; public int slot; public String level; public String title; public String detail; public String status; public Instant snoozedUntil; public Instant occurredAt; }
  class ActionRow { public UUID patientId; public UUID issueId; public String action; public long expectedRevision; public String result; }
  @Select("""
      SELECT id, revision, slot, level, title, detail, status, snoozed_until, occurred_at FROM follow_up_issue
      WHERE patient_id = #{patientId} AND (status = 'OPEN' OR (status = 'SNOOZED' AND snoozed_until <= #{now}))
      ORDER BY occurred_at DESC, id LIMIT 101
      """)
  List<IssueRow> visible(@Param("patientId") UUID patientId, @Param("now") Instant now);
  @Select("""
      SELECT id, revision, slot, level, title, detail, status, snoozed_until, occurred_at FROM follow_up_issue
      WHERE patient_id = #{patientId} AND id = #{issueId} FOR UPDATE
      """)
  IssueRow lock(@Param("patientId") UUID patientId, @Param("issueId") UUID issueId);
  @Select("SELECT patient_id, issue_id, action, expected_revision, result::text AS result FROM follow_up_action WHERE actor_id = #{actorId} AND request_key = #{key}")
  ActionRow action(@Param("actorId") UUID actorId, @Param("key") String key);
  @Insert("""
      INSERT INTO follow_up_action(id, issue_id, patient_id, actor_id, request_key, action, expected_revision, result, source, created_at)
      VALUES (#{id}, #{issueId}, #{patientId}, #{actorId}, #{key}, #{action}, #{revision}, CAST(#{result} AS jsonb), 'MANAGEMENT', #{now})
      """)
  int insertAction(@Param("id") UUID id, @Param("issueId") UUID issueId, @Param("patientId") UUID patientId,
      @Param("actorId") UUID actorId, @Param("key") String key, @Param("action") String action,
      @Param("revision") long revision, @Param("result") String result, @Param("now") Instant now);
  @Update("UPDATE follow_up_issue SET status = #{status}, revision = #{revision}, snoozed_until = #{until} WHERE id = #{issueId} AND patient_id = #{patientId}")
  int updateIssue(@Param("patientId") UUID patientId, @Param("issueId") UUID issueId, @Param("status") String status,
      @Param("revision") long revision, @Param("until") Instant until);
}
