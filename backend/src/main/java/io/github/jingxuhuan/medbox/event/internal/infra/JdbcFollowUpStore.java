package io.github.jingxuhuan.medbox.event.internal.infra;

import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps.Issue;
import io.github.jingxuhuan.medbox.event.internal.application.FollowUpStore;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class JdbcFollowUpStore implements FollowUpStore {
  private final JdbcTemplate jdbc;
  private final ObjectMapper json;
  JdbcFollowUpStore(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
  @Override public List<Issue> visible(UUID patientId, Instant now) {
    return jdbc.query("""
        SELECT * FROM follow_up_issue WHERE patient_id = ?
          AND (status = 'OPEN' OR (status = 'SNOOZED' AND snoozed_until <= ?))
        ORDER BY occurred_at DESC, id LIMIT 101
        """, this::issue, patientId, Timestamp.from(now));
  }
  @Override public Optional<Issue> lock(UUID patientId, UUID issueId) {
    return jdbc.query("SELECT * FROM follow_up_issue WHERE patient_id = ? AND id = ? FOR UPDATE",
        this::issue, patientId, issueId).stream().findFirst();
  }
  private Issue issue(ResultSet rs, int row) throws SQLException {
    Timestamp snoozed = rs.getTimestamp("snoozed_until");
    return new Issue(rs.getObject("id", UUID.class), rs.getLong("revision"), rs.getInt("slot"),
        rs.getString("level"), rs.getString("title"), rs.getString("detail"), rs.getString("status"),
        snoozed == null ? null : snoozed.toInstant(), rs.getTimestamp("occurred_at").toInstant(), false);
  }
  @Override public Optional<SavedAction> action(UUID actorId, String key) {
    return jdbc.query("SELECT * FROM follow_up_action WHERE actor_id = ? AND request_key = ?",
        (rs, row) -> new SavedAction(rs.getObject("patient_id", UUID.class), rs.getObject("issue_id", UUID.class),
            rs.getString("action"), rs.getLong("expected_revision"), json.readValue(rs.getString("result"), Issue.class)),
        actorId, key).stream().findFirst();
  }
  @Override public void record(UUID patientId, UUID actorId, String key, String action, long expectedRevision, Issue result, Instant now) {
    jdbc.update("""
        INSERT INTO follow_up_action(id, issue_id, patient_id, actor_id, request_key, action, expected_revision, result, source, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, 'MANAGEMENT', ?)
        """, UUID.randomUUID(), result.id(), patientId, actorId, key, action, expectedRevision,
        json.writeValueAsString(result), Timestamp.from(now));
    jdbc.update("""
        UPDATE follow_up_issue SET status = ?, revision = ?, snoozed_until = ? WHERE id = ? AND patient_id = ?
        """, result.status(), result.revision(), result.snoozedUntil() == null ? null : Timestamp.from(result.snoozedUntil()),
        result.id(), patientId);
  }
}
