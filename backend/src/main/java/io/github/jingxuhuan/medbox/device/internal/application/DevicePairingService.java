package io.github.jingxuhuan.medbox.device.internal.application;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.jingxuhuan.medbox.device.internal.domain.ConfirmationStatus;
import io.github.jingxuhuan.medbox.device.internal.domain.ConflictType;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceConnectionStatus;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceJwtClaims;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceKind;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException.Code;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.BindingConfirmationRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceAuthSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceBindingRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.PairingSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec.ParsedPairingInput;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec.ParsedQrUri;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec.ParsedShortCode;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingSessionStatus;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.TreeSet;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Profile("!local")
public class DevicePairingService {
  private static final Logger LOG = LoggerFactory.getLogger(DevicePairingService.class);
  private static final String DEVICE_READ_PERMISSION = "device.read";
  private static final String DEVICE_BIND_PERMISSION = "device.bind";
  private static final Duration PAIRING_TTL = Duration.ofSeconds(180);
  private static final Duration CLAIM_WINDOW_TTL = Duration.ofSeconds(180);
  private static final Duration WS_TICKET_TTL = Duration.ofSeconds(30);
  private static final String DEFAULT_MODEL = "MB6-V1";

  private final DevicePairingStore store;
  private final ObjectAuthorization authorization;
  private final DeviceTokenCodec tokenCodec;
  private final DeviceJwtService jwtService;
  private final DeviceConnectionRegistry connectionRegistry;
  private final DeviceRateLimiter rateLimiter;
  private final Clock clock;
  private final TransactionTemplate transactions;

  public DevicePairingService(
      DevicePairingStore store,
      ObjectAuthorization authorization,
      DeviceTokenCodec tokenCodec,
      DeviceJwtService jwtService,
      DeviceConnectionRegistry connectionRegistry,
      DeviceRateLimiter rateLimiter,
      Clock clock,
      @Qualifier("devicePairingTransactions") TransactionTemplate transactions) {
    this.store = store;
    this.authorization = authorization;
    this.tokenCodec = tokenCodec;
    this.jwtService = jwtService;
    this.connectionRegistry = connectionRegistry;
    this.rateLimiter = rateLimiter;
    this.clock = clock;
    this.transactions = transactions;
  }

  public record CreatedPairingSession(
      UUID pairingId,
      String deviceId,
      String fingerprint,
      String qrPayload,
      String shortCode,
      String claimToken,
      Instant expiresAt) {
    @Override
    public String toString() {
      return "CreatedPairingSession[pairingId="
          + pairingId
          + ", deviceId="
          + deviceId
          + ", expiresAt="
          + expiresAt
          + "]";
    }
  }

  public record PairingStatusView(
      UUID pairingId,
      String deviceId,
      PairingSessionStatus status,
      Instant expiresAt,
      Instant claimExpiresAt) {}

  public record BindingPreviewView(
      String deviceId,
      String deviceModel,
      String fingerprint,
      UUID patientId,
      ConflictType conflictType) {}

  public record ConfirmedBindingView(
      UUID bindingId, String deviceId, long bindingEpoch, Instant boundAt) {}

  public record CurrentBindingView(
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      Instant boundAt,
      DeviceConnectionStatus connectionStatus) {}

  public record CurrentBindingEnvelope(CurrentBindingView binding) {}

  public record ConfirmationStatusView(
      ConfirmationStatus status,
      @JsonInclude(JsonInclude.Include.NON_NULL) ConfirmedBindingView binding) {
    public static ConfirmationStatusView ofStatus(ConfirmationStatus status) {
      return new ConfirmationStatusView(status, null);
    }

    public static ConfirmationStatusView succeeded(ConfirmedBindingView binding) {
      return new ConfirmationStatusView(ConfirmationStatus.SUCCEEDED, binding);
    }
  }

  public record ClaimedDeviceTokenView(
      String deviceId,
      long bindingEpoch,
      String accessToken,
      String tokenType,
      Instant expiresAt) {
    @Override
    public String toString() {
      return "ClaimedDeviceTokenView[deviceId="
          + deviceId
          + ", bindingEpoch="
          + bindingEpoch
          + ", accessToken=REDACTED, expiresAt="
          + expiresAt
          + "]";
    }
  }

  public record WsTicketView(
      String ticket, String deviceId, long bindingEpoch, Instant expiresAt) {
    @Override
    public String toString() {
      return "WsTicketView[deviceId="
          + deviceId
          + ", bindingEpoch="
          + bindingEpoch
          + ", ticket=REDACTED, expiresAt="
          + expiresAt
          + "]";
    }
  }

  public record UnboundDeviceView(String deviceId, Instant unboundAt) {}

  public CreatedPairingSession createSession(
      String requestedDeviceId,
      String requestedKind,
      String requestedModel,
      Integer requestedSlotCount,
      String clientKey) {
    Instant now = clock.instant();
    String rateKey = clientKey == null || clientKey.isBlank() ? "unknown" : clientKey;
    if (!rateLimiter.allow("pair-ip:" + rateKey, 30, 60, now)) {
      throw new DevicePairingException(Code.RATE_LIMITED);
    }

    String deviceId =
        requestedDeviceId == null || requestedDeviceId.isBlank()
            ? tokenCodec.randomVirtualDeviceId()
            : requestedDeviceId.trim();
    if (!PairingQrCodec.isValidDeviceId(deviceId)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    if (!rateLimiter.allow("pair-dev:" + deviceId, 15, 60, now)) {
      throw new DevicePairingException(Code.RATE_LIMITED);
    }

    DeviceKind kind =
        requestedKind == null || requestedKind.isBlank()
            ? DeviceKind.VIRTUAL
            : DeviceKind.fromName(requestedKind);
    if (kind == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String model =
        requestedModel == null || requestedModel.isBlank()
            ? DEFAULT_MODEL
            : requestedModel.trim();
    if (model.length() > 32) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    int slotCount = requestedSlotCount == null ? 6 : requestedSlotCount;
    if (slotCount != 6) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }

    return transactions.execute(status -> {
      Optional<DeviceRecord> existingDevice = store.findDevice(deviceId);
      if (existingDevice.isPresent()) {
        DeviceRecord device = existingDevice.get();
        if (!device.active()) {
          throw new DevicePairingException(Code.DEVICE_DISABLED);
        }
        if (device.deviceKind() != null && device.deviceKind() != kind) {
          throw new DevicePairingException(Code.DEVICE_KIND_MISMATCH);
        }
      }
      String fingerprint =
          existingDevice
              .map(DeviceRecord::deviceFingerprint)
              .filter(fp -> fp != null && PairingQrCodec.FINGERPRINT_PATTERN.matcher(fp).matches())
              .orElseGet(tokenCodec::randomFingerprint);

      store.cancelPendingPairingSessions(deviceId);

      UUID pairingId = UUID.randomUUID();
      String pairingToken = tokenCodec.randomUrlSafeToken(32);
      String claimToken = tokenCodec.randomUrlSafeToken(32);
      String shortCode = tokenCodec.randomShortCode(fingerprint);
      String qrPayload =
          PairingQrCodec.buildQrPayload(deviceId, kind, model, slotCount, fingerprint, pairingToken);
      Instant expiresAt = now.plus(PAIRING_TTL);

      store.insertPairingSession(
          pairingId,
          deviceId,
          kind,
          model,
          slotCount,
          fingerprint,
          tokenCodec.sha256Hex(pairingToken),
          tokenCodec.sha256Hex(shortCode),
          tokenCodec.sha256Hex(claimToken),
          now,
          expiresAt);

      LOG.info("Device pairing session created: pairingId={} deviceId={} kind={}", pairingId, deviceId, kind);
      return new CreatedPairingSession(
          pairingId, deviceId, fingerprint, qrPayload, shortCode, claimToken, expiresAt);
    });
  }

  public PairingStatusView getSessionStatus(UUID pairingId, String claimToken) {
    validateClaimHeader(claimToken);
    Instant now = clock.instant();
    return transactions.execute(status -> {
      PairingSessionRecord session =
          store
              .findPairingSessionById(pairingId)
              .orElseThrow(() -> new DevicePairingException(Code.PAIRING_NOT_FOUND));
      verifyClaimToken(session, claimToken);
      PairingSessionStatus effective = session.status();
      if (effective == PairingSessionStatus.PENDING && !now.isBefore(session.expiresAt())) {
        store.markPairingExpired(pairingId);
        effective = PairingSessionStatus.EXPIRED;
      }
      return new PairingStatusView(
          session.id(), session.deviceId(), effective, session.expiresAt(), session.claimExpiresAt());
    });
  }

  public PairingStatusView cancelSession(UUID pairingId, String claimToken) {
    validateClaimHeader(claimToken);
    Instant now = clock.instant();
    return transactions.execute(status -> {
      PairingSessionRecord session =
          store
              .lockPairingSessionById(pairingId)
              .orElseThrow(() -> new DevicePairingException(Code.PAIRING_NOT_FOUND));
      verifyClaimToken(session, claimToken);
      return switch (session.status()) {
        case PENDING -> {
          if (!now.isBefore(session.expiresAt())) {
            store.markPairingExpired(pairingId);
            yield new PairingStatusView(
                session.id(),
                session.deviceId(),
                PairingSessionStatus.EXPIRED,
                session.expiresAt(),
                null);
          }
          store.markPairingCancelled(pairingId);
          LOG.info("Device pairing session cancelled: pairingId={} deviceId={}", pairingId, session.deviceId());
          yield new PairingStatusView(
              session.id(),
              session.deviceId(),
              PairingSessionStatus.CANCELLED,
              session.expiresAt(),
              null);
        }
        case CANCELLED, EXPIRED -> new PairingStatusView(
            session.id(), session.deviceId(), session.status(), session.expiresAt(), null);
        case CONFIRMED, CLAIMED -> throw new DevicePairingException(Code.PAIRING_ALREADY_CONFIRMED);
      };
    });
  }

  public BindingPreviewView previewBinding(
      AuthenticatedActor actor, UUID patientId, String pairingInput) {
    if (actor == null || patientId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    requireBindPermission(actor.actorId(), patientId);
    ParsedPairingInput parsed = PairingQrCodec.parsePairingInput(pairingInput);
    Instant now = clock.instant();

    return transactions.execute(status -> {
      PairingSessionRecord session = findSessionForInput(parsed, false);
      verifySessionPendingAndMatches(session, parsed, now);

      Optional<DeviceRecord> device = store.findDevice(session.deviceId());
      if (device.isPresent()) {
        validateDeviceCompatibility(device.get(), session.deviceKind());
      }
      Optional<DeviceBindingRecord> deviceActiveBinding =
          store.findActiveBindingByDevice(session.deviceId());
      guardHistoryConsistency(device, deviceActiveBinding);

      Optional<DeviceBindingRecord> patientActiveBinding =
          store.findActiveBindingByPatient(patientId);
      if (patientActiveBinding.isPresent()
          && !patientActiveBinding.get().deviceId().equals(session.deviceId())) {
        Optional<DeviceRecord> oldDevice = store.findDevice(patientActiveBinding.get().deviceId());
        guardHistoryConsistency(oldDevice, patientActiveBinding);
      }

      boolean deviceBoundOther =
          deviceActiveBinding.isPresent() && !deviceActiveBinding.get().patientId().equals(patientId);
      boolean patientHasOtherDevice =
          patientActiveBinding.isPresent()
              && !patientActiveBinding.get().deviceId().equals(session.deviceId());

      return new BindingPreviewView(
          session.deviceId(),
          session.deviceModel(),
          session.deviceFingerprint(),
          patientId,
          ConflictType.of(patientHasOtherDevice, deviceBoundOther));
    });
  }

  public CurrentBindingEnvelope getCurrentBinding(AuthenticatedActor actor, UUID patientId) {
    if (actor == null || patientId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    requirePermission(actor.actorId(), patientId, DEVICE_READ_PERMISSION);

    return transactions.execute(status -> {
      Optional<DeviceBindingRecord> activeBinding = store.findActiveBindingByPatient(patientId);
      List<DeviceRecord> devices = store.findDevicesByPatient(patientId);
      if (activeBinding.isEmpty()) {
        if (!devices.isEmpty()) {
          throw new DevicePairingException(Code.BINDING_HISTORY_INCONSISTENT);
        }
        return new CurrentBindingEnvelope(null);
      }
      DeviceBindingRecord binding = activeBinding.get();
      if (devices.size() != 1
          || !devices.getFirst().id().equals(binding.deviceId())
          || devices.getFirst().bindingEpoch() != binding.bindingEpoch()
          || !patientId.equals(devices.getFirst().patientId())) {
        throw new DevicePairingException(Code.BINDING_HISTORY_INCONSISTENT);
      }
      DeviceConnectionStatus connectionStatus =
          connectionRegistry.connectionStatus(binding.deviceId(), binding.bindingEpoch());
      return new CurrentBindingEnvelope(
          new CurrentBindingView(
              binding.id(),
              binding.deviceId(),
              binding.bindingEpoch(),
              binding.boundAt(),
              connectionStatus == null ? DeviceConnectionStatus.UNKNOWN : connectionStatus));
    });
  }

  public ConfirmationStatusView getConfirmationStatus(
      AuthenticatedActor actor, UUID patientId, String idempotencyKey) {
    if (actor == null || patientId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String normalizedKey = normalizeIdempotencyKey(idempotencyKey);
    requireBindPermission(actor.actorId(), patientId);

    return transactions.execute(status -> {
      Optional<BindingConfirmationRecord> found =
          store.findConfirmation(actor.actorId(), normalizedKey);
      Optional<PairingSessionRecord> legacy =
          legacyConfirmation(actor.actorId(), patientId, normalizedKey);
      if (found.isEmpty()) {
        return legacy.map(DevicePairingService::legacyConfirmationView)
            .orElseGet(() -> ConfirmationStatusView.ofStatus(ConfirmationStatus.UNKNOWN));
      }
      BindingConfirmationRecord record = found.get();
      if (!patientId.equals(record.patientId())) {
        throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
      }
      legacy.ifPresent(session -> ensureLegacyResultConsistent(session, record));
      return toConfirmationStatusView(record);
    });
  }

  public ConfirmationStatusView cancelConfirmation(
      AuthenticatedActor actor, UUID patientId, String idempotencyKey) {
    if (actor == null || patientId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String normalizedKey = normalizeIdempotencyKey(idempotencyKey);
    requireBindPermission(actor.actorId(), patientId);
    Instant now = clock.instant();

    ConfirmationStatusView result =
        transactions.execute(status -> {
          requireBindPermission(actor.actorId(), patientId);
          Optional<PairingSessionRecord> legacy =
              legacyConfirmation(actor.actorId(), patientId, normalizedKey);
          if (legacy.isPresent()) {
            store.findConfirmation(actor.actorId(), normalizedKey)
                .ifPresent(record -> ensureLegacyResultConsistent(legacy.get(), record));
            return legacyConfirmationView(legacy.get());
          }
          if (store.tryInsertCancelledConfirmation(
              UUID.randomUUID(), actor.actorId(), normalizedKey, patientId, now)) {
            return ConfirmationStatusView.ofStatus(ConfirmationStatus.CANCELLED);
          }

          Optional<BindingConfirmationRecord> locked;
          try {
            locked = store.tryLockConfirmationNoWait(actor.actorId(), normalizedKey);
          } catch (PessimisticLockingFailureException inFlight) {
            return ConfirmationStatusView.ofStatus(ConfirmationStatus.PENDING);
          }

          if (locked.isEmpty()) {
            if (store.tryInsertCancelledConfirmation(
                UUID.randomUUID(), actor.actorId(), normalizedKey, patientId, now)) {
              return ConfirmationStatusView.ofStatus(ConfirmationStatus.CANCELLED);
            }
            return ConfirmationStatusView.ofStatus(ConfirmationStatus.PENDING);
          }

          BindingConfirmationRecord record = locked.get();
          if (!patientId.equals(record.patientId())) {
            throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
          }
          return toConfirmationStatusView(record);
        });

    if (result.status() == ConfirmationStatus.CANCELLED) {
      LOG.info(
          "Device binding confirmation cancelled: actorId={} patientId={}",
          actor.actorId(),
          patientId);
    }
    return result;
  }

  public ConfirmedBindingView confirmBinding(
      AuthenticatedActor actor,
      String idempotencyKey,
      UUID patientId,
      String pairingInput,
      boolean confirmRebind) {
    if (actor == null || patientId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String normalizedKey = normalizeIdempotencyKey(idempotencyKey);
    requireBindPermission(actor.actorId(), patientId);
    ParsedPairingInput parsed = PairingQrCodec.parsePairingInput(pairingInput);
    String requestFingerprint = computeConfirmRequestFingerprint(patientId, parsed, confirmRebind);
    Instant now = clock.instant();

    record ConfirmOutcome(
        ConfirmedBindingView view, List<String> devicesToDisconnect, boolean replayed) {}

    ConfirmOutcome outcome =
        transactions.execute(status -> {
          // 1. Re-verify authorization and serialize on durable (actorId, idempotencyKey) row.
          requireBindPermission(actor.actorId(), patientId);
          store.tryInsertPendingConfirmation(
              UUID.randomUUID(), actor.actorId(), normalizedKey, patientId, requestFingerprint, now);
          BindingConfirmationRecord confirmation =
              store
                  .lockConfirmation(actor.actorId(), normalizedKey)
                  .orElseThrow(
                      () -> new IllegalStateException("Binding confirmation lock row missing"));
          if (!patientId.equals(confirmation.patientId())) {
            throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
          }
          switch (confirmation.status()) {
            case SUCCEEDED -> {
              if (!constantTimeEquals(confirmation.requestFingerprint(), requestFingerprint)) {
                throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
              }
              return new ConfirmOutcome(
                  new ConfirmedBindingView(
                      confirmation.bindingId(),
                      confirmation.deviceId(),
                      confirmation.bindingEpoch(),
                      confirmation.boundAt()),
                  List.of(),
                  true);
            }
            case CANCELLED -> throw new DevicePairingException(Code.CONFIRMATION_CANCELLED);
            case REJECTED -> throw new DevicePairingException(Code.CONFIRMATION_REJECTED);
            case PENDING -> {
              if (confirmation.requestFingerprint() != null
                  && !constantTimeEquals(confirmation.requestFingerprint(), requestFingerprint)) {
                throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
              }
            }
            case UNKNOWN -> throw new IllegalStateException("Unexpected UNKNOWN persisted status");
          }

          // Fallback compatibility check if a pre-V9 session already recorded this idempotency key.
          Optional<PairingSessionRecord> existingByKey =
              store.findPairingSessionByIdempotencyKey(actor.actorId(), normalizedKey);
          if (existingByKey.isPresent()) {
            PairingSessionRecord prev = existingByKey.get();
            if (!patientId.equals(prev.targetPatientId())
                || !matchesPairingInput(prev, parsed)) {
              throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
            }
            store.markConfirmationSucceeded(
                confirmation.id(),
                prev.confirmedBindingId(),
                prev.deviceId(),
                prev.confirmedEpoch(),
                prev.confirmedAt(),
                now);
            return new ConfirmOutcome(
                new ConfirmedBindingView(
                    prev.confirmedBindingId(),
                    prev.deviceId(),
                    prev.confirmedEpoch(),
                    prev.confirmedAt()),
                List.of(),
                true);
          }

          // 2. Lock the pairing session and validate it is still pending and matches input.
          PairingSessionRecord session = findSessionForInput(parsed, true);
          verifySessionPendingAndMatches(session, parsed, now);

          // 3. Determine all affected device IDs and lock in strict lexicographical order.
          Optional<DeviceBindingRecord> patientCurrentPre =
              store.findActiveBindingByPatient(patientId);
          var deviceIdsToLock = new TreeSet<String>();
          deviceIdsToLock.add(session.deviceId());
          patientCurrentPre.ifPresent(b -> deviceIdsToLock.add(b.deviceId()));

          Optional<DeviceRecord> targetDevice = Optional.empty();
          Optional<DeviceBindingRecord> targetActiveBinding = Optional.empty();
          Optional<DeviceRecord> oldPatientDevice = Optional.empty();
          Optional<DeviceBindingRecord> oldPatientActiveBinding = Optional.empty();

          for (String lockedDeviceId : deviceIdsToLock) {
            Optional<DeviceRecord> dev = store.lockDevice(lockedDeviceId);
            Optional<DeviceBindingRecord> activeBinding =
                store.lockActiveBindingByDevice(lockedDeviceId);
            store.lockActiveAuthSessionByDevice(lockedDeviceId);
            guardHistoryConsistency(dev, activeBinding);
            if (lockedDeviceId.equals(session.deviceId())) {
              targetDevice = dev;
              targetActiveBinding = activeBinding;
            } else {
              oldPatientDevice = dev;
              oldPatientActiveBinding = activeBinding;
            }
          }

          // Re-check patient's current active binding under lock in case it changed concurrently.
          Optional<DeviceBindingRecord> patientCurrentLocked =
              store.findActiveBindingByPatient(patientId);
          if (patientCurrentLocked.isPresent()
              && !deviceIdsToLock.contains(patientCurrentLocked.get().deviceId())) {
            throw new DevicePairingException(Code.REBIND_CONFIRMATION_REQUIRED, ConflictType.PATIENT_HAS_DEVICE);
          }

          // 4. Provision or validate target device record (anonymous open never writes device table).
          if (targetDevice.isEmpty()) {
            store.insertDevice(
                session.deviceId(),
                session.deviceKind(),
                session.deviceModel(),
                session.slotCount(),
                session.deviceFingerprint(),
                now);
          } else {
            validateDeviceCompatibility(targetDevice.get(), session.deviceKind());
          }

          Instant claimExpiresAt = now.plus(CLAIM_WINDOW_TTL);
          var toDisconnect = new LinkedHashSet<String>();

          // 5. Same device + same patient credential recovery: keep existing binding & bindingEpoch!
          if (targetActiveBinding.isPresent()
              && targetActiveBinding.get().patientId().equals(patientId)
              && oldPatientActiveBinding.isEmpty()) {
            DeviceBindingRecord existing = targetActiveBinding.get();
            store.revokeActiveAuthSessionsForDevice(
                session.deviceId(), actor.actorId(), now, "CREDENTIAL_RECOVERY");
            store.updateDeviceBindingPointer(
                session.deviceId(),
                patientId,
                existing.bindingEpoch(),
                false,
                session.deviceKind(),
                session.deviceModel(),
                session.deviceFingerprint());
            store.markPairingConfirmed(
                session.id(),
                patientId,
                actor.actorId(),
                normalizedKey,
                existing.id(),
                existing.bindingEpoch(),
                now,
                claimExpiresAt);
            store.markConfirmationSucceeded(
                confirmation.id(),
                existing.id(),
                session.deviceId(),
                existing.bindingEpoch(),
                now,
                now);
            toDisconnect.add(session.deviceId());
            return new ConfirmOutcome(
                new ConfirmedBindingView(
                    existing.id(), session.deviceId(), existing.bindingEpoch(), now),
                new ArrayList<>(toDisconnect),
                false);
          }

          // 6. Compute conflicts and enforce explicit rebind confirmation.
          boolean deviceBoundOther =
              targetActiveBinding.isPresent()
                  && !targetActiveBinding.get().patientId().equals(patientId);
          boolean patientHasOtherDevice =
              oldPatientActiveBinding.isPresent()
                  && oldPatientActiveBinding.get().patientId().equals(patientId);
          ConflictType conflict = ConflictType.of(patientHasOtherDevice, deviceBoundOther);
          if (conflict != ConflictType.NONE && !confirmRebind) {
            throw new DevicePairingException(Code.REBIND_CONFIRMATION_REQUIRED, conflict);
          }

          if (patientHasOtherDevice) {
            DeviceBindingRecord oldBinding = oldPatientActiveBinding.get();
            store.closeActiveBinding(oldBinding.id(), actor.actorId(), now);
            store.revokeActiveAuthSessionsForDevice(
                oldBinding.deviceId(), actor.actorId(), now, "REBOUND");
            DeviceRecord oldDev = oldPatientDevice.orElse(null);
            store.updateDeviceBindingPointer(
                oldBinding.deviceId(),
                null,
                oldBinding.bindingEpoch(),
                true,
                oldDev == null ? null : oldDev.deviceKind(),
                oldDev == null ? null : oldDev.deviceModel(),
                oldDev == null ? null : oldDev.deviceFingerprint());
            toDisconnect.add(oldBinding.deviceId());
          }

          if (deviceBoundOther) {
            DeviceBindingRecord prevDeviceBinding = targetActiveBinding.get();
            store.closeActiveBinding(prevDeviceBinding.id(), actor.actorId(), now);
            store.revokeActiveAuthSessionsForDevice(
                session.deviceId(), actor.actorId(), now, "REBOUND");
            toDisconnect.add(session.deviceId());
          }

          long maxEpoch = store.findMaxBindingEpoch(session.deviceId());
          long newEpoch = maxEpoch <= 0 ? 1L : maxEpoch + 1L;
          UUID newBindingId = UUID.randomUUID();
          store.insertBinding(
              newBindingId, session.deviceId(), newEpoch, patientId, actor.actorId(), now);
          store.updateDeviceBindingPointer(
              session.deviceId(),
              patientId,
              newEpoch,
              true,
              session.deviceKind(),
              session.deviceModel(),
              session.deviceFingerprint());
          store.markPairingConfirmed(
              session.id(),
              patientId,
              actor.actorId(),
              normalizedKey,
              newBindingId,
              newEpoch,
              now,
              claimExpiresAt);
          store.markConfirmationSucceeded(
              confirmation.id(),
              newBindingId,
              session.deviceId(),
              newEpoch,
              now,
              now);

          return new ConfirmOutcome(
              new ConfirmedBindingView(newBindingId, session.deviceId(), newEpoch, now),
              new ArrayList<>(toDisconnect),
              false);
        });

    if (!outcome.replayed()) {
      for (String affectedDeviceId : outcome.devicesToDisconnect()) {
        connectionRegistry.disconnectDevice(affectedDeviceId, "BINDING_CHANGED");
      }
      LOG.info(
          "Device binding confirmed: actorId={} patientId={} deviceId={} bindingId={} bindingEpoch={}",
          actor.actorId(),
          patientId,
          outcome.view().deviceId(),
          outcome.view().bindingId(),
          outcome.view().bindingEpoch());
    }
    return outcome.view();
  }

  public ClaimedDeviceTokenView claimDeviceToken(UUID pairingId, String claimToken) {
    validateClaimHeader(claimToken);
    Instant now = clock.instant();

    return transactions.execute(status -> {
      PairingSessionRecord session =
          store
              .lockPairingSessionById(pairingId)
              .orElseThrow(() -> new DevicePairingException(Code.PAIRING_NOT_FOUND));
      verifyClaimToken(session, claimToken);

      switch (session.status()) {
        case PENDING -> throw new DevicePairingException(Code.PAIRING_NOT_CONFIRMED);
        case EXPIRED -> throw new DevicePairingException(Code.PAIRING_EXPIRED);
        case CANCELLED -> throw new DevicePairingException(Code.PAIRING_CANCELLED);
        case CONFIRMED, CLAIMED -> {
          if (session.claimExpiresAt() == null || !now.isBefore(session.claimExpiresAt())) {
            throw new DevicePairingException(Code.CLAIM_WINDOW_EXPIRED);
          }
        }
      }

      // Lock device and verify binding is still active and matches the confirmed binding/epoch.
      DeviceRecord device =
          store
              .lockDevice(session.deviceId())
              .orElseThrow(() -> new DevicePairingException(Code.DEVICE_NOT_BOUND));
      if (!device.active()) {
        throw new DevicePairingException(Code.DEVICE_DISABLED);
      }
      DeviceBindingRecord activeBinding =
          store
              .lockActiveBindingByDevice(session.deviceId())
              .orElseThrow(() -> new DevicePairingException(Code.DEVICE_NOT_BOUND));
      if (!activeBinding.id().equals(session.confirmedBindingId())
          || activeBinding.bindingEpoch() != session.confirmedEpoch()
          || device.bindingEpoch() != session.confirmedEpoch()) {
        throw new DevicePairingException(Code.CLAIM_WINDOW_EXPIRED);
      }

      // Serial claim retry keeps at most one active device_auth_session per device.
      store.lockActiveAuthSessionByDevice(session.deviceId());
      store.revokeActiveAuthSessionsForDevice(
          session.deviceId(), null, now, "CLAIM_RETRY_SUPERSEDED");

      UUID authSessionId = UUID.randomUUID();
      store.insertAuthSession(
          authSessionId,
          session.deviceId(),
          activeBinding.bindingEpoch(),
          session.confirmedBy(),
          now);

      var signed =
          jwtService.issue(session.deviceId(), activeBinding.bindingEpoch(), authSessionId, now);
      store.markPairingClaimed(session.id(), authSessionId, now);

      LOG.info(
          "Device JWT claimed: pairingId={} deviceId={} bindingEpoch={} authSessionId={}",
          pairingId,
          session.deviceId(),
          activeBinding.bindingEpoch(),
          authSessionId);
      return new ClaimedDeviceTokenView(
          session.deviceId(),
          activeBinding.bindingEpoch(),
          signed.accessToken(),
          "Bearer",
          signed.expiresAt());
    });
  }

  public UnboundDeviceView unbindDevice(AuthenticatedActor actor, String deviceId) {
    if (actor == null || !PairingQrCodec.isValidDeviceId(deviceId)) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    Instant now = clock.instant();

    UUID unboundPatientId =
        transactions.execute(status -> {
          Optional<DeviceRecord> device = store.lockDevice(deviceId);
          Optional<DeviceBindingRecord> activeBinding = store.lockActiveBindingByDevice(deviceId);
          store.lockActiveAuthSessionByDevice(deviceId);
          guardHistoryConsistency(device, activeBinding);

          if (activeBinding.isEmpty()) {
            throw new DevicePairingException(Code.DEVICE_NOT_BOUND);
          }
          DeviceBindingRecord binding = activeBinding.get();
          requireBindPermission(actor.actorId(), binding.patientId());

          store.closeActiveBinding(binding.id(), actor.actorId(), now);
          store.revokeActiveAuthSessionsForDevice(deviceId, actor.actorId(), now, "UNBOUND");
          DeviceRecord dev = device.orElseThrow();
          store.updateDeviceBindingPointer(
              deviceId,
              null,
              binding.bindingEpoch(),
              true,
              dev.deviceKind(),
              dev.deviceModel(),
              dev.deviceFingerprint());
          return binding.patientId();
        });

    connectionRegistry.disconnectDevice(deviceId, "UNBOUND");
    LOG.info(
        "Device unbound: actorId={} patientId={} deviceId={}",
        actor.actorId(),
        unboundPatientId,
        deviceId);
    return new UnboundDeviceView(deviceId, now);
  }

  public WsTicketView issueWsTicket(String rawDeviceJwt) {
    Instant now = clock.instant();
    DeviceJwtClaims claims = verifyActiveDeviceJwt(rawDeviceJwt, now);
    String rawTicket = tokenCodec.randomUrlSafeToken(32);
    Instant expiresAt = now.plus(WS_TICKET_TTL);

    transactions.executeWithoutResult(
        status ->
            store.insertWsTicket(
                UUID.randomUUID(),
                claims.deviceId(),
                claims.sessionId(),
                claims.bindingEpoch(),
                tokenCodec.sha256Hex(rawTicket),
                now,
                expiresAt));

    return new WsTicketView(rawTicket, claims.deviceId(), claims.bindingEpoch(), expiresAt);
  }

  public ClaimedDeviceTokenView refreshDeviceToken(String rawDeviceJwt) {
    Instant now = clock.instant();
    DeviceJwtClaims claims = verifyActiveDeviceJwt(rawDeviceJwt, now);
    // New JWT shares the same revocable sid so old token survives lost responses while revocation kills both.
    var signed =
        jwtService.issue(claims.deviceId(), claims.bindingEpoch(), claims.sessionId(), now);
    return new ClaimedDeviceTokenView(
        claims.deviceId(),
        claims.bindingEpoch(),
        signed.accessToken(),
        "Bearer",
        signed.expiresAt());
  }

  public Optional<WsTicketRecord> consumeWsTicketForHandshake(String deviceId, String rawTicket) {
    if (!PairingQrCodec.isValidDeviceId(deviceId)
        || rawTicket == null
        || rawTicket.length() < 16
        || rawTicket.length() > 128) {
      return Optional.empty();
    }
    Instant now = clock.instant();
    return transactions.execute(status -> {
      Optional<WsTicketRecord> ticket =
          store.consumeWsTicket(deviceId, tokenCodec.sha256Hex(rawTicket), now);
      if (ticket.isEmpty()) return Optional.empty();
      WsTicketRecord consumed = ticket.get();
      if (!isDeviceSessionCurrentlyValid(
          consumed.deviceId(), consumed.sessionId(), consumed.bindingEpoch())) {
        return Optional.empty();
      }
      return Optional.of(consumed);
    });
  }

  private DeviceJwtClaims verifyActiveDeviceJwt(String rawDeviceJwt, Instant now) {
    if (rawDeviceJwt == null || rawDeviceJwt.isBlank()) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    DeviceJwtClaims claims = jwtService.verify(rawDeviceJwt, now);
    boolean valid =
        Boolean.TRUE.equals(
            transactions.execute(
                status ->
                    isDeviceSessionCurrentlyValid(
                        claims.deviceId(), claims.sessionId(), claims.bindingEpoch())));
    if (!valid) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    return claims;
  }

  private boolean isDeviceSessionCurrentlyValid(
      String deviceId, UUID authSessionId, long bindingEpoch) {
    Optional<DeviceAuthSessionRecord> authSession = store.findAuthSessionById(authSessionId);
    if (authSession.isEmpty()
        || !authSession.get().active()
        || !authSession.get().deviceId().equals(deviceId)
        || authSession.get().bindingEpoch() != bindingEpoch) {
      return false;
    }
    Optional<DeviceRecord> device = store.findDevice(deviceId);
    if (device.isEmpty()
        || !device.get().active()
        || device.get().bindingEpoch() != bindingEpoch
        || device.get().patientId() == null) {
      return false;
    }
    Optional<DeviceBindingRecord> binding = store.findActiveBindingByDevice(deviceId);
    return binding.isPresent()
        && binding.get().bindingEpoch() == bindingEpoch
        && binding.get().patientId().equals(device.get().patientId());
  }

  private void requireBindPermission(UUID actorId, UUID patientId) {
    requirePermission(actorId, patientId, DEVICE_BIND_PERMISSION);
  }

  private void requirePermission(UUID actorId, UUID patientId, String permissionCode) {
    try {
      authorization.requirePatientPermission(actorId, patientId, permissionCode);
    } catch (AuthorizationException denied) {
      throw new DevicePairingException(Code.ACCESS_DENIED);
    }
  }

  private static String normalizeIdempotencyKey(String idempotencyKey) {
    if (idempotencyKey == null || idempotencyKey.isBlank()) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    String normalized = idempotencyKey.trim();
    if (normalized.length() > 128) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    return normalized;
  }

  private String computeConfirmRequestFingerprint(
      UUID patientId, ParsedPairingInput parsed, boolean confirmRebind) {
    String inputPart =
        switch (parsed) {
          case ParsedQrUri qr ->
              "QR:"
                  + tokenCodec.sha256Hex(qr.pairingToken())
                  + ":"
                  + qr.deviceId()
                  + ":"
                  + qr.deviceKind().name()
                  + ":"
                  + qr.deviceModel()
                  + ":"
                  + qr.slotCount()
                  + ":"
                  + qr.fingerprint();
          case ParsedShortCode sc -> "SC:" + tokenCodec.sha256Hex(sc.normalizedShortCode());
        };
    return tokenCodec.sha256Hex(patientId + "|" + inputPart + "|" + confirmRebind);
  }

  private static ConfirmationStatusView toConfirmationStatusView(BindingConfirmationRecord record) {
    return switch (record.status()) {
      case SUCCEEDED ->
          ConfirmationStatusView.succeeded(
              new ConfirmedBindingView(
                  record.bindingId(),
                  record.deviceId(),
                  record.bindingEpoch(),
                  record.boundAt()));
      case REJECTED, CANCELLED, PENDING, UNKNOWN ->
          ConfirmationStatusView.ofStatus(record.status());
    };
  }

  private Optional<PairingSessionRecord> legacyConfirmation(
      UUID actorId, UUID patientId, String idempotencyKey) {
    Optional<PairingSessionRecord> found =
        store.findPairingSessionByIdempotencyKey(actorId, idempotencyKey);
    if (found.isEmpty()) return Optional.empty();
    PairingSessionRecord session = found.get();
    if (!patientId.equals(session.targetPatientId())) {
      throw new DevicePairingException(Code.IDEMPOTENCY_CONFLICT);
    }
    if ((session.status() != PairingSessionStatus.CONFIRMED
            && session.status() != PairingSessionStatus.CLAIMED)
        || session.confirmedBindingId() == null
        || session.confirmedEpoch() == null
        || session.confirmedAt() == null) {
      throw new DevicePairingException(Code.BINDING_HISTORY_INCONSISTENT);
    }
    return found;
  }

  private static ConfirmationStatusView legacyConfirmationView(PairingSessionRecord session) {
    return ConfirmationStatusView.succeeded(
        new ConfirmedBindingView(
            session.confirmedBindingId(),
            session.deviceId(),
            session.confirmedEpoch(),
            session.confirmedAt()));
  }

  private static void ensureLegacyResultConsistent(
      PairingSessionRecord legacy, BindingConfirmationRecord current) {
    if (current.status() != ConfirmationStatus.SUCCEEDED
        || !legacy.targetPatientId().equals(current.patientId())
        || !legacy.confirmedBindingId().equals(current.bindingId())
        || !legacy.deviceId().equals(current.deviceId())
        || !legacy.confirmedEpoch().equals(current.bindingEpoch())
        || !legacy.confirmedAt().equals(current.boundAt())) {
      throw new DevicePairingException(Code.BINDING_HISTORY_INCONSISTENT);
    }
  }

  private PairingSessionRecord findSessionForInput(ParsedPairingInput input, boolean lock) {
    Optional<PairingSessionRecord> session =
        switch (input) {
          case ParsedQrUri qr -> {
            String digest = tokenCodec.sha256Hex(qr.pairingToken());
            yield lock
                ? store.lockPairingSessionByTokenDigest(digest)
                : store.findPairingSessionByTokenDigest(digest);
          }
          case ParsedShortCode sc -> {
            String digest = tokenCodec.sha256Hex(sc.normalizedShortCode());
            yield lock
                ? store.lockPairingSessionByShortCodeDigest(digest)
                : store.findPairingSessionByShortCodeDigest(digest);
          }
        };
    return session.orElseThrow(() -> new DevicePairingException(Code.PAIRING_NOT_FOUND));
  }

  private void verifySessionPendingAndMatches(
      PairingSessionRecord session, ParsedPairingInput input, Instant now) {
    if (input instanceof ParsedQrUri qr) {
      if (!session.deviceId().equals(qr.deviceId())
          || session.deviceKind() != qr.deviceKind()
          || !session.deviceModel().equals(qr.deviceModel())
          || session.slotCount() != qr.slotCount()
          || !session.deviceFingerprint().equals(qr.fingerprint())) {
        throw new DevicePairingException(Code.INVALID_INPUT);
      }
    }
    switch (session.status()) {
      case CANCELLED -> throw new DevicePairingException(Code.PAIRING_CANCELLED);
      case EXPIRED -> throw new DevicePairingException(Code.PAIRING_EXPIRED);
      case CONFIRMED, CLAIMED -> throw new DevicePairingException(Code.PAIRING_ALREADY_USED);
      case PENDING -> {
        if (!now.isBefore(session.expiresAt())) {
          store.markPairingExpired(session.id());
          throw new DevicePairingException(Code.PAIRING_EXPIRED);
        }
      }
    }
  }

  private boolean matchesPairingInput(PairingSessionRecord session, ParsedPairingInput input) {
    return switch (input) {
      case ParsedQrUri qr ->
          constantTimeEquals(session.pairingTokenDigest(), tokenCodec.sha256Hex(qr.pairingToken()))
              && session.deviceId().equals(qr.deviceId())
              && session.deviceFingerprint().equals(qr.fingerprint());
      case ParsedShortCode sc ->
          constantTimeEquals(
              session.shortCodeDigest(), tokenCodec.sha256Hex(sc.normalizedShortCode()));
    };
  }

  private void validateDeviceCompatibility(DeviceRecord device, DeviceKind expectedKind) {
    if (!device.active()) {
      throw new DevicePairingException(Code.DEVICE_DISABLED);
    }
    if (device.deviceKind() != null && device.deviceKind() != expectedKind) {
      throw new DevicePairingException(Code.DEVICE_KIND_MISMATCH);
    }
  }

  private void guardHistoryConsistency(
      Optional<DeviceRecord> device, Optional<DeviceBindingRecord> activeBinding) {
    if (device.isPresent() && device.get().patientId() != null) {
      if (activeBinding.isEmpty()
          || !activeBinding.get().patientId().equals(device.get().patientId())
          || activeBinding.get().bindingEpoch() != device.get().bindingEpoch()) {
        throw new DevicePairingException(Code.BINDING_HISTORY_INCONSISTENT);
      }
    }
  }

  private void validateClaimHeader(String claimToken) {
    if (claimToken == null || !PairingQrCodec.PAIRING_TOKEN_PATTERN.matcher(claimToken).matches()) {
      throw new DevicePairingException(Code.INVALID_CLAIM_TOKEN);
    }
  }

  private void verifyClaimToken(PairingSessionRecord session, String rawClaimToken) {
    String digest = tokenCodec.sha256Hex(rawClaimToken);
    if (!constantTimeEquals(session.claimTokenDigest(), digest)) {
      throw new DevicePairingException(Code.INVALID_CLAIM_TOKEN);
    }
  }

  private static boolean constantTimeEquals(String a, String b) {
    if (a == null || b == null) return false;
    return MessageDigest.isEqual(
        a.getBytes(StandardCharsets.US_ASCII), b.getBytes(StandardCharsets.US_ASCII));
  }
}
