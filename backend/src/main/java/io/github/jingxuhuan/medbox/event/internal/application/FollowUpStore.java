package io.github.jingxuhuan.medbox.event.internal.application;

import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps.Issue;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FollowUpStore {
  record SavedAction(UUID patientId, UUID issueId, String action, long expectedRevision, Issue result) {}
  List<Issue> visible(UUID patientId, Instant now);
  Optional<Issue> lock(UUID patientId, UUID issueId);
  Optional<SavedAction> action(UUID actorId, String key);
  void record(UUID patientId, UUID actorId, String key, String action, long expectedRevision, Issue result, Instant now);
}
