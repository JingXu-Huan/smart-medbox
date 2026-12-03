package io.github.jingxuhuan.medbox.event.internal.infra;

import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps.Issue;
import io.github.jingxuhuan.medbox.event.internal.application.FollowUpStore;
import io.github.jingxuhuan.medbox.event.internal.infra.persistence.FollowUpMapper;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@Profile("!local")
class MyBatisFollowUpStore implements FollowUpStore {
  private final FollowUpMapper mapper;
  private final ObjectMapper json;
  MyBatisFollowUpStore(FollowUpMapper mapper, ObjectMapper json) { this.mapper = mapper; this.json = json; }
  private Issue issue(FollowUpMapper.IssueRow row) {
    return new Issue(row.id, row.revision, row.slot, row.level, row.title, row.detail, row.status, row.snoozedUntil, row.occurredAt, false);
  }
  @Override public List<Issue> visible(UUID patientId, Instant now) { return mapper.visible(patientId, now).stream().map(this::issue).toList(); }
  @Override public Optional<Issue> lock(UUID patientId, UUID issueId) { return Optional.ofNullable(mapper.lock(patientId, issueId)).map(this::issue); }
  @Override public Optional<SavedAction> action(UUID actorId, String key) {
    return Optional.ofNullable(mapper.action(actorId, key)).map(row -> new SavedAction(row.patientId, row.issueId,
        row.action, row.expectedRevision, json.readValue(row.result, Issue.class)));
  }
  @Override public void record(UUID patientId, UUID actorId, String key, String action, long expectedRevision, Issue result, Instant now) {
    mapper.insertAction(UUID.randomUUID(), result.id(), patientId, actorId, key, action, expectedRevision, json.writeValueAsString(result), now);
    mapper.updateIssue(patientId, result.id(), result.status(), result.revision(), result.snoozedUntil());
  }
}
