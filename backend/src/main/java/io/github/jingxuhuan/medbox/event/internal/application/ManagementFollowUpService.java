package io.github.jingxuhuan.medbox.event.internal.application;

import io.github.jingxuhuan.medbox.event.external.FollowUpRejected;
import io.github.jingxuhuan.medbox.event.external.ManagementFollowUps;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@Profile("!local")
class ManagementFollowUpService implements ManagementFollowUps {
  private static final Logger LOG = LoggerFactory.getLogger(ManagementFollowUpService.class);
  private final FollowUpStore store;
  private final ObjectAuthorization authorization;
  private final Clock clock;
  ManagementFollowUpService(FollowUpStore store, ObjectAuthorization authorization, Clock clock) {
    this.store = store; this.authorization = authorization; this.clock = clock;
  }

  @Override
  @Transactional(readOnly = true)
  public Issues list(UUID actorId, UUID patientId) {
    authorization.requirePatientPermission(actorId, patientId, "event.read");
    List<Issue> items = store.visible(patientId, clock.instant());
    return new Issues(items.stream().limit(100).toList(), items.size() > 100,
        "UNAVAILABLE", "DEVICE_EVENT_INGESTION_NOT_CONNECTED");
  }

  @Override
  @Transactional
  public Issue act(UUID actorId, UUID patientId, UUID issueId, String key, ActionChange request) {
    authorization.requirePatientPermission(actorId, patientId, "event.manage");
    if (key == null || !key.matches("[A-Za-z0-9_-]{1,128}") || request == null
        || request.expectedRevision() == null || request.expectedRevision() < 0
        || !("RESOLVE".equals(request.action()) || "SNOOZE".equals(request.action()))) {
      throw new FollowUpRejected("INVALID_ACTION");
    }
    Issue replay = replay(actorId, patientId, issueId, key, request);
    if (replay != null) return replay;
    Issue current = store.lock(patientId, issueId).orElseThrow(() -> new FollowUpRejected("ISSUE_NOT_FOUND"));
    replay = replay(actorId, patientId, issueId, key, request);
    if (replay != null) return replay;
    authorization.requirePatientPermission(actorId, patientId, "event.manage");
    if (current.revision() != request.expectedRevision()) throw new FollowUpRejected("REVISION_CONFLICT");
    if ("RESOLVED".equals(current.status())) throw new FollowUpRejected("ISSUE_ALREADY_RESOLVED");
    Instant now = clock.instant();
    boolean snooze = "SNOOZE".equals(request.action());
    Issue result = new Issue(current.id(), current.revision() + 1, current.slot(), current.level(),
        current.title(), current.detail(), snooze ? "SNOOZED" : "RESOLVED",
        snooze ? now.plus(Duration.ofMinutes(30)) : null, current.occurredAt(), false);
    store.record(patientId, actorId, key, request.action(), request.expectedRevision(), result, now);
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        LOG.info("Follow-up disposition committed actorId={} patientId={} issueId={} action={}",
            actorId, patientId, issueId, request.action());
      }
    });
    return result;
  }

  private Issue replay(UUID actorId, UUID patientId, UUID issueId, String key, ActionChange change) {
    return store.action(actorId, key).map(saved -> {
      if (!saved.patientId().equals(patientId) || !saved.issueId().equals(issueId)
          || !saved.action().equals(change.action()) || saved.expectedRevision() != change.expectedRevision()) {
        throw new FollowUpRejected("IDEMPOTENCY_CONFLICT");
      }
      return saved.result();
    }).orElse(null);
  }
}
