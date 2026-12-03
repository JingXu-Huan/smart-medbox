package io.github.jingxuhuan.medbox.event.external;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ManagementFollowUps {
  Issues list(UUID actorId, UUID patientId);
  Issue act(UUID actorId, UUID patientId, UUID issueId, String key, ActionChange request);
  record ActionChange(Long expectedRevision, String action) {}
  record Issue(UUID id, long revision, int slot, String level, String title, String detail,
      String status, Instant snoozedUntil, Instant occurredAt, boolean countsAsDose) {}
  record Issues(List<Issue> items, boolean hasMore, String dataStatus, String reason) {
    public Issues { items = List.copyOf(items); }
  }
}
