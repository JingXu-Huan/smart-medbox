package io.github.jingxuhuan.medbox.device.internal.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.device.internal.domain.ConfirmationStatus;
import io.github.jingxuhuan.medbox.device.internal.domain.ConflictType;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceConnectionStatus;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceKind;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException.Code;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.BindingConfirmationRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceAuthSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceBindingRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.PairingSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingSessionStatus;
import io.github.jingxuhuan.medbox.device.internal.infra.DeviceJwtProperties;
import io.github.jingxuhuan.medbox.device.internal.infra.Hs256DeviceJwtService;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

class DevicePairingServiceTest {
  private static final Instant T0 = Instant.parse("2026-12-03T08:00:00Z");
  private final InMemoryPairingStore store = new InMemoryPairingStore();
  private final ObjectAuthorization authorization = mock(ObjectAuthorization.class);
  private final DeviceConnectionRegistry connections = mock(DeviceConnectionRegistry.class);
  private final DeviceJwtService jwtService =
      new Hs256DeviceJwtService(
          new DeviceJwtProperties(
              "smart-medbox",
              "medbox-device",
              "test-kid",
              "synthetic-test-secret-at-least-32-bytes-long!!"),
          new ObjectMapper());
  private Instant now = T0;

  private DevicePairingService service() {
    var tokenCounter = new AtomicInteger(1);
    DeviceTokenCodec codec =
        new DeviceTokenCodec() {
          @Override
          public String randomUrlSafeToken(int byteLength) {
            return ("tok" + tokenCounter.getAndIncrement() + "_").concat("A".repeat(32)).substring(0, 32);
          }

          @Override
          public String randomFingerprint() {
            return "9A4F2C1E";
          }

          @Override
          public String randomShortCode(String fingerprint) {
            return "MB6-" + fingerprint.substring(0, 4) + "-7K2P9X";
          }

          @Override
          public String randomVirtualDeviceId() {
            return "vbox-0001";
          }

          @Override
          public String sha256Hex(String raw) {
            try {
              return HexFormat.of()
                  .formatHex(
                      MessageDigest.getInstance("SHA-256")
                          .digest(raw.getBytes(StandardCharsets.UTF_8)));
            } catch (Exception e) {
              throw new IllegalStateException(e);
            }
          }
        };
    var tx =
        new TransactionTemplate(
            new AbstractPlatformTransactionManager() {
              @Override
              protected Object doGetTransaction() {
                return new Object();
              }

              @Override
              protected void doBegin(Object transaction, TransactionDefinition definition) {
                store.beginTransaction();
              }

              @Override
              protected void doCommit(DefaultTransactionStatus status) {
                store.commitTransaction();
              }

              @Override
              protected void doRollback(DefaultTransactionStatus status) {
                store.rollbackTransaction();
              }
            });
    Clock mutableClock =
        new Clock() {
          @Override
          public ZoneOffset getZone() {
            return ZoneOffset.UTC;
          }

          @Override
          public Clock withZone(java.time.ZoneId zone) {
            return this;
          }

          @Override
          public Instant instant() {
            return now;
          }
        };
    return new DevicePairingService(
        store,
        authorization,
        codec,
        jwtService,
        connections,
        (bucket, max, win, ts) -> true,
        mutableClock,
        tx);
  }

  @Test
  void fullLifecycleBindIdempotentRetryClaimRecoveryWsTicketAndRefresh() {
    var svc = service();
    UUID managerId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    var actor = new AuthenticatedActor(managerId, UUID.randomUUID(), "林女士");

    // 1. Box opens 180s pairing session (does NOT insert device row yet)
    var created = svc.createSession("vbox-01", "VIRTUAL", "MB6-V1", 6, "192.168.1.20");
    assertTrue(store.findDevice("vbox-01").isEmpty());
    assertEquals(PairingSessionStatus.PENDING, svc.getSessionStatus(created.pairingId(), created.claimToken()).status());

    // 2. Preview works with both QR URI and manual short code
    var previewByQr = svc.previewBinding(actor, patientId, created.qrPayload());
    assertEquals(ConflictType.NONE, previewByQr.conflictType());
    assertEquals("9A4F2C1E", previewByQr.fingerprint());
    var previewByCode = svc.previewBinding(actor, patientId, created.shortCode());
    assertEquals("vbox-01", previewByCode.deviceId());

    // 3. Confirm binding with Idempotency-Key -> creates device & epoch 1
    var confirmed = svc.confirmBinding(actor, "idem-1", patientId, created.qrPayload(), false);
    assertEquals(1L, confirmed.bindingEpoch());
    assertTrue(store.findDevice("vbox-01").isPresent());

    // Network retry with same Idempotency-Key returns same result without bumping epoch
    var replayed = svc.confirmBinding(actor, "idem-1", patientId, created.qrPayload(), false);
    assertEquals(confirmed.bindingId(), replayed.bindingId());
    assertEquals(1L, replayed.bindingEpoch());

    // Reusing Idempotency-Key for a different patient fails with 409 IDEMPOTENCY_CONFLICT
    var mismatch =
        assertThrows(
            DevicePairingException.class,
            () -> svc.confirmBinding(actor, "idem-1", UUID.randomUUID(), created.qrPayload(), false));
    assertEquals(Code.IDEMPOTENCY_CONFLICT, mismatch.code());

    // 4. Device claims 72h JWT; serial retry within claim window recovers lost response cleanly
    var claimed1 = svc.claimDeviceToken(created.pairingId(), created.claimToken());
    assertEquals(1L, claimed1.bindingEpoch());
    var claimed2 = svc.claimDeviceToken(created.pairingId(), created.claimToken());
    assertEquals(1L, claimed2.bindingEpoch());
    assertEquals(1, store.activeAuthSessionCount("vbox-01"));

    // 5. Device exchanges JWT for 30s single-use WS ticket & consumes it once
    var ticket = svc.issueWsTicket(claimed2.accessToken());
    assertTrue(svc.consumeWsTicketForHandshake("vbox-01", ticket.ticket()).isPresent());
    assertTrue(svc.consumeWsTicketForHandshake("vbox-01", ticket.ticket()).isEmpty());

    // 6. Refresh returns new JWT sharing same revocable sid
    var refreshed = svc.refreshDeviceToken(claimed2.accessToken());
    assertEquals(1L, refreshed.bindingEpoch());
    assertEquals(
        jwtService.verify(claimed2.accessToken(), now).sessionId(),
        jwtService.verify(refreshed.accessToken(), now).sessionId());

    // 7. Claim window expiry rejects further claim retries
    now = now.plusSeconds(181);
    var expiredClaim =
        assertThrows(
            DevicePairingException.class,
            () -> svc.claimDeviceToken(created.pairingId(), created.claimToken()));
    assertEquals(Code.CLAIM_WINDOW_EXPIRED, expiredClaim.code());
  }

  @Test
  void samePatientRecoveryKeepsEpochWhileTrueRebindRequiresConfirmAndIncrementsEpoch() {
    var svc = service();
    UUID managerId = UUID.randomUUID();
    UUID patientA = UUID.randomUUID();
    UUID patientB = UUID.randomUUID();
    var actor = new AuthenticatedActor(managerId, UUID.randomUUID(), "林女士");

    // Initial bind to patient A -> epoch 1
    var s1 = svc.createSession("vbox-01", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    var b1 = svc.confirmBinding(actor, "k1", patientA, s1.qrPayload(), false);
    assertEquals(1L, b1.bindingEpoch());
    var tok1 = svc.claimDeviceToken(s1.pairingId(), s1.claimToken());

    // Same device + same patient recovery keeps epoch 1 (no unnecessary epoch bump)
    var s2 = svc.createSession("vbox-01", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    assertEquals(ConflictType.NONE, svc.previewBinding(actor, patientA, s2.qrPayload()).conflictType());
    var b2 = svc.confirmBinding(actor, "k2", patientA, s2.qrPayload(), false);
    assertEquals(1L, b2.bindingEpoch());
    assertEquals(b1.bindingId(), b2.bindingId());
    // Old JWT is immediately revoked on recovery
    assertThrows(DevicePairingException.class, () -> svc.issueWsTicket(tok1.accessToken()));

    // True rebind to patient B requires explicit confirmRebind=true
    var s3 = svc.createSession("vbox-01", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    assertEquals(
        ConflictType.DEVICE_BOUND_OTHER,
        svc.previewBinding(actor, patientB, s3.qrPayload()).conflictType());
    var needConfirm =
        assertThrows(
            DevicePairingException.class,
            () -> svc.confirmBinding(actor, "k3", patientB, s3.qrPayload(), false));
    assertEquals(Code.REBIND_CONFIRMATION_REQUIRED, needConfirm.code());
    assertEquals(ConflictType.DEVICE_BOUND_OTHER, needConfirm.conflictType());

    var b3 = svc.confirmBinding(actor, "k3-ok", patientB, s3.qrPayload(), true);
    assertEquals(2L, b3.bindingEpoch());
    verify(connections, atLeastOnce()).disconnectDevice("vbox-01", "BINDING_CHANGED");

    // Unbind revokes active session and disconnects live socket
    var tok3 = svc.claimDeviceToken(s3.pairingId(), s3.claimToken());
    svc.unbindDevice(actor, "vbox-01");
    verify(connections).disconnectDevice("vbox-01", "UNBOUND");
    assertThrows(DevicePairingException.class, () -> svc.issueWsTicket(tok3.accessToken()));
  }

  @Test
  void authorizationFailureExpiredAndCancelledSessionsAreExplicitlyRejected() {
    var svc = service();
    UUID managerId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    var actor = new AuthenticatedActor(managerId, UUID.randomUUID(), "普通用户");

    var s1 = svc.createSession("vbox-02", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    doThrow(new AuthorizationException(AuthorizationException.Code.FORBIDDEN))
        .when(authorization)
        .requirePatientPermission(managerId, patientId, "device.bind");

    var denied =
        assertThrows(
            DevicePairingException.class,
            () -> svc.previewBinding(actor, patientId, s1.qrPayload()));
    assertEquals(Code.ACCESS_DENIED, denied.code());

    reset(authorization);
    svc.cancelSession(s1.pairingId(), s1.claimToken());
    var cancelled =
        assertThrows(
            DevicePairingException.class,
            () -> svc.previewBinding(actor, patientId, s1.qrPayload()));
    assertEquals(Code.PAIRING_CANCELLED, cancelled.code());

    var s2 = svc.createSession("vbox-02", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    now = now.plusSeconds(181);
    var expired =
        assertThrows(
            DevicePairingException.class,
            () -> svc.previewBinding(actor, patientId, s2.qrPayload()));
    assertEquals(Code.PAIRING_EXPIRED, expired.code());
  }

  @Test
  void currentBindingRequiresReadPermissionAndNeverFabricatesConnectionState() {
    var svc = service();
    UUID actorId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    var actor = new AuthenticatedActor(actorId, UUID.randomUUID(), "林女士");

    // Unbound patient returns {binding: null}
    assertNull(svc.getCurrentBinding(actor, patientId).binding());

    // Bind device
    var created = svc.createSession("vbox-10", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    var confirmed = svc.confirmBinding(actor, "k-cur-1", patientId, created.qrPayload(), false);

    // Without live connection, connectionStatus is UNKNOWN (never guessed)
    when(connections.connectionStatus("vbox-10", 1L)).thenReturn(DeviceConnectionStatus.UNKNOWN);
    var unknownState = svc.getCurrentBinding(actor, patientId).binding();
    assertNotNull(unknownState);
    assertEquals(confirmed.bindingId(), unknownState.bindingId());
    assertEquals("vbox-10", unknownState.deviceId());
    assertEquals(1L, unknownState.bindingEpoch());
    assertEquals(DeviceConnectionStatus.UNKNOWN, unknownState.connectionStatus());

    // When live WebSocket verified for same epoch exists, connectionStatus is ONLINE
    when(connections.connectionStatus("vbox-10", 1L)).thenReturn(DeviceConnectionStatus.ONLINE);
    assertEquals(
        DeviceConnectionStatus.ONLINE,
        svc.getCurrentBinding(actor, patientId).binding().connectionStatus());

    // Without device.read permission -> 403 ACCESS_DENIED (never disguised as null)
    doThrow(new AuthorizationException(AuthorizationException.Code.FORBIDDEN))
        .when(authorization)
        .requirePatientPermission(actorId, patientId, "device.read");
    var denied =
        assertThrows(
            DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId));
    assertEquals(Code.ACCESS_DENIED, denied.code());
  }

  @Test
  void confirmationStatusAndCancelFenceGuaranteeNoLateCommitAndNoCrossPatientLeak() {
    var svc = service();
    UUID actorId = UUID.randomUUID();
    UUID otherActorId = UUID.randomUUID();
    UUID patientA = UUID.randomUUID();
    UUID patientB = UUID.randomUUID();
    var actor = new AuthenticatedActor(actorId, UUID.randomUUID(), "林女士");
    var otherActor = new AuthenticatedActor(otherActorId, UUID.randomUUID(), "他人");

    // 1. Missing record returns UNKNOWN (never asserts failure)
    var unknown = svc.getConfirmationStatus(actor, patientA, "never-seen");
    assertEquals(ConfirmationStatus.UNKNOWN, unknown.status());
    assertNull(unknown.binding());

    // 2. Pre-emptive cancel plants durable CANCELLED fence and blocks late confirm
    var s1 = svc.createSession("vbox-20", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    var cancelled1 = svc.cancelConfirmation(actor, patientA, "fence-key");
    assertEquals(ConfirmationStatus.CANCELLED, cancelled1.status());
    // Repeat cancel is idempotent
    assertEquals(
        ConfirmationStatus.CANCELLED,
        svc.cancelConfirmation(actor, patientA, "fence-key").status());
    assertEquals(
        ConfirmationStatus.CANCELLED,
        svc.getConfirmationStatus(actor, patientA, "fence-key").status());

    // Late confirm with fenced key MUST fail and leave device unbound
    var fenced =
        assertThrows(
            DevicePairingException.class,
            () -> svc.confirmBinding(actor, "fence-key", patientA, s1.qrPayload(), false));
    assertEquals(Code.CONFIRMATION_CANCELLED, fenced.code());
    assertNull(svc.getCurrentBinding(actor, patientA).binding());

    // 3. Successful confirm persists SUCCEEDED atomically; status & cancel both return SUCCEEDED + original binding
    var confirmed = svc.confirmBinding(actor, "ok-key", patientA, s1.qrPayload(), false);
    var statusAfter = svc.getConfirmationStatus(actor, patientA, "ok-key");
    assertEquals(ConfirmationStatus.SUCCEEDED, statusAfter.status());
    assertEquals(confirmed, statusAfter.binding());
    var cancelAfter = svc.cancelConfirmation(actor, patientA, "ok-key");
    assertEquals(ConfirmationStatus.SUCCEEDED, cancelAfter.status());
    assertEquals(confirmed, cancelAfter.binding());

    // 4. Querying/cancelling another patient with same key fails with 409 IDEMPOTENCY_CONFLICT (no leak)
    assertEquals(
        Code.IDEMPOTENCY_CONFLICT,
        assertThrows(
                DevicePairingException.class,
                () -> svc.getConfirmationStatus(actor, patientB, "ok-key"))
            .code());
    assertEquals(
        Code.IDEMPOTENCY_CONFLICT,
        assertThrows(
                DevicePairingException.class,
                () -> svc.cancelConfirmation(actor, patientB, "ok-key"))
            .code());
    // Another actor cannot see actor's key (scoped by actorId)
    assertEquals(
        ConfirmationStatus.UNKNOWN,
        svc.getConfirmationStatus(otherActor, patientA, "ok-key").status());

    // 5. In-flight lock contention on cancel returns PENDING (never falsely claims CANCELLED)
    store.tryInsertPendingConfirmation(
        UUID.randomUUID(), actorId, "inflight-key", patientA, "a".repeat(64), now);
    store.simulateLockContention("inflight-key");
    assertEquals(
        ConfirmationStatus.PENDING,
        svc.cancelConfirmation(actor, patientA, "inflight-key").status());
  }

  @Test
  void currentBindingRejectsInconsistentDevicePointersAndHistory() {
    var svc = service();
    UUID actorId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    var actor = new AuthenticatedActor(actorId, UUID.randomUUID(), "Manager");

    assertNull(svc.getCurrentBinding(actor, patientId).binding());
    store.insertDevice("vbox-history", DeviceKind.VIRTUAL, "MB6-V1", 6, "9A4F2C1E", now);
    store.updateDeviceBindingPointer(
        "vbox-history", patientId, 1, false, DeviceKind.VIRTUAL, "MB6-V1", "9A4F2C1E");
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId)).code());

    UUID bindingId = UUID.randomUUID();
    store.insertBinding(bindingId, "vbox-history", 1, patientId, actorId, now);
    assertEquals(bindingId, svc.getCurrentBinding(actor, patientId).binding().bindingId());

    store.insertDevice("vbox-duplicate", DeviceKind.VIRTUAL, "MB6-V1", 6, "9A4F2C1E", now);
    store.updateDeviceBindingPointer(
        "vbox-duplicate", patientId, 1, false, DeviceKind.VIRTUAL, "MB6-V1", "9A4F2C1E");
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId)).code());
    store.devices.remove("vbox-duplicate");

    store.updateDeviceBindingPointer(
        "vbox-history", patientId, 2, false, DeviceKind.VIRTUAL, "MB6-V1", "9A4F2C1E");
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId)).code());

    store.updateDeviceBindingPointer(
        "vbox-history", UUID.randomUUID(), 1, false, DeviceKind.VIRTUAL, "MB6-V1", "9A4F2C1E");
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId)).code());

    store.devices.remove("vbox-history");
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class, () -> svc.getCurrentBinding(actor, patientId)).code());
  }

  @Test
  void v8ConfirmedBindingIsRecoveredBeforeV9Cancellation() {
    var svc = service();
    UUID actorId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    var actor = new AuthenticatedActor(actorId, UUID.randomUUID(), "Manager");
    var pairing = svc.createSession("vbox-legacy", "VIRTUAL", "MB6-V1", 6, "127.0.0.1");
    var confirmed = svc.confirmBinding(actor, "legacy-key", patientId, pairing.qrPayload(), false);

    // Simulate a V8 confirmation that predates the V9 idempotency table.
    store.confirmations.clear();
    assertEquals(confirmed, svc.getConfirmationStatus(actor, patientId, "legacy-key").binding());
    assertEquals(confirmed, svc.cancelConfirmation(actor, patientId, "legacy-key").binding());
    assertTrue(store.confirmations.isEmpty());
    svc.claimDeviceToken(pairing.pairingId(), pairing.claimToken());
    assertEquals(confirmed, svc.getConfirmationStatus(actor, patientId, "legacy-key").binding());
    assertEquals(Code.IDEMPOTENCY_CONFLICT,
        assertThrows(DevicePairingException.class,
            () -> svc.getConfirmationStatus(actor, UUID.randomUUID(), "legacy-key")).code());

    store.tryInsertCancelledConfirmation(UUID.randomUUID(), actorId, "legacy-key", patientId, now);
    assertEquals(Code.BINDING_HISTORY_INCONSISTENT,
        assertThrows(DevicePairingException.class,
            () -> svc.cancelConfirmation(actor, patientId, "legacy-key")).code());
  }

  private static final class InMemoryPairingStore implements DevicePairingStore {
    final Map<String, DeviceRecord> devices = new HashMap<>();
    final Map<UUID, DeviceBindingRecord> bindings = new HashMap<>();
    final Map<UUID, PairingSessionRecord> pairings = new HashMap<>();
    final Map<UUID, DeviceAuthSessionRecord> authSessions = new HashMap<>();
    final Map<String, WsTicketRecord> ticketsByDigest = new HashMap<>();
    final Map<String, BindingConfirmationRecord> confirmations = new HashMap<>();
    final Set<String> contendedConfirmationKeys = new HashSet<>();
    Map<String, BindingConfirmationRecord> txConfirmationSnapshot;

    void beginTransaction() {
      txConfirmationSnapshot = new HashMap<>(confirmations);
    }

    void commitTransaction() {
      txConfirmationSnapshot = null;
    }

    void rollbackTransaction() {
      if (txConfirmationSnapshot != null) {
        confirmations.clear();
        confirmations.putAll(txConfirmationSnapshot);
        txConfirmationSnapshot = null;
      }
    }

    void simulateLockContention(String idempotencyKey) {
      contendedConfirmationKeys.add(idempotencyKey);
    }

    private static String confirmationKey(UUID actorId, String idempotencyKey) {
      return actorId + "::" + idempotencyKey;
    }

    int activeAuthSessionCount(String deviceId) {
      return (int)
          authSessions.values().stream()
              .filter(s -> s.deviceId().equals(deviceId) && s.active())
              .count();
    }

    @Override
    public Optional<DeviceRecord> findDevice(String deviceId) {
      return Optional.ofNullable(devices.get(deviceId));
    }

    @Override
    public List<DeviceRecord> findDevicesByPatient(UUID patientId) {
      return devices.values().stream()
          .filter(device -> patientId.equals(device.patientId()))
          .limit(2)
          .toList();
    }

    @Override
    public Optional<DeviceRecord> lockDevice(String deviceId) {
      return findDevice(deviceId);
    }

    @Override
    public void insertDevice(
        String deviceId,
        DeviceKind kind,
        String model,
        int slotCount,
        String fingerprint,
        Instant now) {
      devices.put(
          deviceId,
          new DeviceRecord(deviceId, null, 1L, null, kind, model, slotCount, fingerprint, "ACTIVE", now));
    }

    @Override
    public void updateDeviceBindingPointer(
        String deviceId,
        UUID patientId,
        long bindingEpoch,
        boolean clearAppliedPlanVersion,
        DeviceKind kind,
        String model,
        String fingerprint) {
      var prev = devices.get(deviceId);
      devices.put(
          deviceId,
          new DeviceRecord(
              deviceId,
              patientId,
              bindingEpoch,
              clearAppliedPlanVersion ? null : prev.appliedPlanVersion(),
              prev.deviceKind() != null ? prev.deviceKind() : kind,
              model != null ? model : prev.deviceModel(),
              prev.slotCount(),
              fingerprint != null ? fingerprint : prev.deviceFingerprint(),
              prev.status(),
              prev.createdAt()));
    }

    @Override
    public Optional<DeviceBindingRecord> findActiveBindingByDevice(String deviceId) {
      return bindings.values().stream()
          .filter(b -> b.deviceId().equals(deviceId) && b.active())
          .findFirst();
    }

    @Override
    public Optional<DeviceBindingRecord> lockActiveBindingByDevice(String deviceId) {
      return findActiveBindingByDevice(deviceId);
    }

    @Override
    public Optional<DeviceBindingRecord> findActiveBindingByPatient(UUID patientId) {
      return bindings.values().stream()
          .filter(b -> b.patientId().equals(patientId) && b.active())
          .findFirst();
    }

    @Override
    public long findMaxBindingEpoch(String deviceId) {
      return bindings.values().stream()
          .filter(b -> b.deviceId().equals(deviceId))
          .mapToLong(DeviceBindingRecord::bindingEpoch)
          .max()
          .orElse(0L);
    }

    @Override
    public void insertBinding(
        UUID bindingId,
        String deviceId,
        long bindingEpoch,
        UUID patientId,
        UUID boundBy,
        Instant boundAt) {
      bindings.put(
          bindingId,
          new DeviceBindingRecord(
              bindingId, deviceId, bindingEpoch, patientId, boundBy, boundAt, null, null));
    }

    @Override
    public void closeActiveBinding(UUID bindingId, UUID unboundBy, Instant unboundAt) {
      var b = bindings.get(bindingId);
      if (b != null && b.active()) {
        bindings.put(
            bindingId,
            new DeviceBindingRecord(
                b.id(), b.deviceId(), b.bindingEpoch(), b.patientId(), b.boundBy(), b.boundAt(),
                unboundBy, unboundAt));
      }
    }

    @Override
    public void cancelPendingPairingSessions(String deviceId) {
      pairings.replaceAll(
          (id, s) ->
              s.deviceId().equals(deviceId) && s.status() == PairingSessionStatus.PENDING
                  ? copyStatus(s, PairingSessionStatus.CANCELLED)
                  : s);
    }

    @Override
    public void insertPairingSession(
        UUID id,
        String deviceId,
        DeviceKind deviceKind,
        String deviceModel,
        int slotCount,
        String fingerprint,
        String pairingTokenDigest,
        String shortCodeDigest,
        String claimTokenDigest,
        Instant createdAt,
        Instant expiresAt) {
      pairings.put(
          id,
          new PairingSessionRecord(
              id, deviceId, deviceKind, deviceModel, slotCount, fingerprint, pairingTokenDigest,
              shortCodeDigest, claimTokenDigest, PairingSessionStatus.PENDING, null, null, null,
              null, null, null, createdAt, expiresAt, null, null, null));
    }

    @Override
    public Optional<PairingSessionRecord> findPairingSessionById(UUID pairingId) {
      return Optional.ofNullable(pairings.get(pairingId));
    }

    @Override
    public Optional<PairingSessionRecord> lockPairingSessionById(UUID pairingId) {
      return findPairingSessionById(pairingId);
    }

    @Override
    public Optional<PairingSessionRecord> findPairingSessionByTokenDigest(String d) {
      return pairings.values().stream().filter(s -> s.pairingTokenDigest().equals(d)).findFirst();
    }

    @Override
    public Optional<PairingSessionRecord> lockPairingSessionByTokenDigest(String d) {
      return findPairingSessionByTokenDigest(d);
    }

    @Override
    public Optional<PairingSessionRecord> findPairingSessionByShortCodeDigest(String d) {
      return pairings.values().stream().filter(s -> s.shortCodeDigest().equals(d)).findFirst();
    }

    @Override
    public Optional<PairingSessionRecord> lockPairingSessionByShortCodeDigest(String d) {
      return findPairingSessionByShortCodeDigest(d);
    }

    @Override
    public Optional<PairingSessionRecord> findPairingSessionByIdempotencyKey(
        UUID confirmedBy, String idempotencyKey) {
      return pairings.values().stream()
          .filter(
              s ->
                  confirmedBy.equals(s.confirmedBy())
                      && idempotencyKey.equals(s.confirmIdempotencyKey()))
          .findFirst();
    }

    @Override
    public void markPairingExpired(UUID pairingId) {
      pairings.computeIfPresent(pairingId, (id, s) -> copyStatus(s, PairingSessionStatus.EXPIRED));
    }

    @Override
    public void markPairingCancelled(UUID pairingId) {
      pairings.computeIfPresent(pairingId, (id, s) -> copyStatus(s, PairingSessionStatus.CANCELLED));
    }

    @Override
    public void markPairingConfirmed(
        UUID pairingId,
        UUID targetPatientId,
        UUID confirmedBy,
        String confirmIdempotencyKey,
        UUID confirmedBindingId,
        long confirmedEpoch,
        Instant confirmedAt,
        Instant claimExpiresAt) {
      pairings.computeIfPresent(
          pairingId,
          (id, s) ->
              new PairingSessionRecord(
                  s.id(), s.deviceId(), s.deviceKind(), s.deviceModel(), s.slotCount(),
                  s.deviceFingerprint(), s.pairingTokenDigest(), s.shortCodeDigest(),
                  s.claimTokenDigest(), PairingSessionStatus.CONFIRMED, targetPatientId,
                  confirmedBy, confirmIdempotencyKey, confirmedBindingId, confirmedEpoch, null,
                  s.createdAt(), s.expiresAt(), confirmedAt, claimExpiresAt, null));
    }

    @Override
    public void markPairingClaimed(UUID pairingId, UUID claimedSessionId, Instant claimedAt) {
      pairings.computeIfPresent(
          pairingId,
          (id, s) ->
              new PairingSessionRecord(
                  s.id(), s.deviceId(), s.deviceKind(), s.deviceModel(), s.slotCount(),
                  s.deviceFingerprint(), s.pairingTokenDigest(), s.shortCodeDigest(),
                  s.claimTokenDigest(), PairingSessionStatus.CLAIMED, s.targetPatientId(),
                  s.confirmedBy(), s.confirmIdempotencyKey(), s.confirmedBindingId(),
                  s.confirmedEpoch(), claimedSessionId, s.createdAt(), s.expiresAt(),
                  s.confirmedAt(), s.claimExpiresAt(),
                  s.claimedAt() != null ? s.claimedAt() : claimedAt));
    }

    @Override
    public Optional<DeviceAuthSessionRecord> findAuthSessionById(UUID sessionId) {
      return Optional.ofNullable(authSessions.get(sessionId));
    }

    @Override
    public Optional<DeviceAuthSessionRecord> lockActiveAuthSessionByDevice(String deviceId) {
      return authSessions.values().stream()
          .filter(s -> s.deviceId().equals(deviceId) && s.active())
          .findFirst();
    }

    @Override
    public void insertAuthSession(
        UUID sessionId, String deviceId, long bindingEpoch, UUID createdBy, Instant createdAt) {
      authSessions.put(
          sessionId,
          new DeviceAuthSessionRecord(
              sessionId, deviceId, bindingEpoch, createdBy, createdAt, null, null, null));
    }

    @Override
    public void revokeActiveAuthSessionsForDevice(
        String deviceId, UUID revokedBy, Instant revokedAt, String reason) {
      authSessions.replaceAll(
          (id, s) ->
              s.deviceId().equals(deviceId) && s.active()
                  ? new DeviceAuthSessionRecord(
                      s.id(), s.deviceId(), s.bindingEpoch(), s.createdBy(), s.createdAt(),
                      revokedAt, revokedBy, reason)
                  : s);
    }

    @Override
    public void insertWsTicket(
        UUID ticketId,
        String deviceId,
        UUID sessionId,
        long bindingEpoch,
        String ticketDigest,
        Instant createdAt,
        Instant expiresAt) {
      ticketsByDigest.put(
          ticketDigest,
          new WsTicketRecord(ticketId, deviceId, sessionId, bindingEpoch, createdAt, expiresAt, null));
    }

    @Override
    public Optional<WsTicketRecord> consumeWsTicket(
        String deviceId, String ticketDigest, Instant now) {
      var ticket = ticketsByDigest.get(ticketDigest);
      if (ticket == null
          || !ticket.deviceId().equals(deviceId)
          || ticket.consumedAt() != null
          || !now.isBefore(ticket.expiresAt())) {
        return Optional.empty();
      }
      var consumed =
          new WsTicketRecord(
              ticket.id(), ticket.deviceId(), ticket.sessionId(), ticket.bindingEpoch(),
              ticket.createdAt(), ticket.expiresAt(), now);
      ticketsByDigest.put(ticketDigest, consumed);
      return Optional.of(consumed);
    }

    @Override
    public Optional<BindingConfirmationRecord> findConfirmation(
        UUID actorId, String idempotencyKey) {
      return Optional.ofNullable(confirmations.get(confirmationKey(actorId, idempotencyKey)));
    }

    @Override
    public boolean tryInsertPendingConfirmation(
        UUID id,
        UUID actorId,
        String idempotencyKey,
        UUID patientId,
        String requestFingerprint,
        Instant now) {
      String key = confirmationKey(actorId, idempotencyKey);
      if (confirmations.containsKey(key)) {
        return false;
      }
      confirmations.put(
          key,
          new BindingConfirmationRecord(
              id,
              actorId,
              idempotencyKey,
              patientId,
              requestFingerprint,
              ConfirmationStatus.PENDING,
              null,
              null,
              null,
              null,
              null,
              now,
              now));
      return true;
    }

    @Override
    public boolean tryInsertCancelledConfirmation(
        UUID id, UUID actorId, String idempotencyKey, UUID patientId, Instant now) {
      String key = confirmationKey(actorId, idempotencyKey);
      if (confirmations.containsKey(key)) {
        return false;
      }
      confirmations.put(
          key,
          new BindingConfirmationRecord(
              id,
              actorId,
              idempotencyKey,
              patientId,
              null,
              ConfirmationStatus.CANCELLED,
              null,
              null,
              null,
              null,
              null,
              now,
              now));
      return true;
    }

    @Override
    public Optional<BindingConfirmationRecord> lockConfirmation(
        UUID actorId, String idempotencyKey) {
      return findConfirmation(actorId, idempotencyKey);
    }

    @Override
    public Optional<BindingConfirmationRecord> tryLockConfirmationNoWait(
        UUID actorId, String idempotencyKey) {
      if (contendedConfirmationKeys.contains(idempotencyKey)) {
        throw new CannotAcquireLockException("Simulated FOR UPDATE NOWAIT lock contention");
      }
      return findConfirmation(actorId, idempotencyKey);
    }

    @Override
    public void markConfirmationSucceeded(
        UUID confirmationId,
        UUID bindingId,
        String deviceId,
        long bindingEpoch,
        Instant boundAt,
        Instant now) {
      confirmations.replaceAll(
          (k, rec) ->
              rec.id().equals(confirmationId) && rec.status() == ConfirmationStatus.PENDING
                  ? new BindingConfirmationRecord(
                      rec.id(),
                      rec.actorId(),
                      rec.idempotencyKey(),
                      rec.patientId(),
                      rec.requestFingerprint(),
                      ConfirmationStatus.SUCCEEDED,
                      bindingId,
                      deviceId,
                      bindingEpoch,
                      boundAt,
                      null,
                      rec.createdAt(),
                      now)
                  : rec);
    }

    private static PairingSessionRecord copyStatus(
        PairingSessionRecord s, PairingSessionStatus next) {
      return new PairingSessionRecord(
          s.id(), s.deviceId(), s.deviceKind(), s.deviceModel(), s.slotCount(),
          s.deviceFingerprint(), s.pairingTokenDigest(), s.shortCodeDigest(),
          s.claimTokenDigest(), next, s.targetPatientId(), s.confirmedBy(),
          s.confirmIdempotencyKey(), s.confirmedBindingId(), s.confirmedEpoch(),
          s.claimedSessionId(), s.createdAt(), s.expiresAt(), s.confirmedAt(),
          s.claimExpiresAt(), s.claimedAt());
    }
  }
}
