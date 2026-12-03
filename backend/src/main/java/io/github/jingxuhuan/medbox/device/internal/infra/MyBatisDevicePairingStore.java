package io.github.jingxuhuan.medbox.device.internal.infra;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingStore;
import io.github.jingxuhuan.medbox.device.internal.domain.ConfirmationStatus;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceKind;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.BindingConfirmationRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceAuthSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceBindingRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.PairingSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingSessionStatus;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceAuthSessionMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceAuthSessionPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingConfirmationMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingConfirmationPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePairingSessionMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePairingSessionPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceWsTicketMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceWsTicketPo;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class MyBatisDevicePairingStore implements DevicePairingStore {
  private final DeviceMapper deviceMapper;
  private final DeviceBindingMapper bindingMapper;
  private final DevicePairingSessionMapper pairingSessionMapper;
  private final DeviceAuthSessionMapper authSessionMapper;
  private final DeviceWsTicketMapper wsTicketMapper;
  private final DeviceBindingConfirmationMapper confirmationMapper;

  MyBatisDevicePairingStore(
      DeviceMapper deviceMapper,
      DeviceBindingMapper bindingMapper,
      DevicePairingSessionMapper pairingSessionMapper,
      DeviceAuthSessionMapper authSessionMapper,
      DeviceWsTicketMapper wsTicketMapper,
      DeviceBindingConfirmationMapper confirmationMapper) {
    this.deviceMapper = deviceMapper;
    this.bindingMapper = bindingMapper;
    this.pairingSessionMapper = pairingSessionMapper;
    this.authSessionMapper = authSessionMapper;
    this.wsTicketMapper = wsTicketMapper;
    this.confirmationMapper = confirmationMapper;
  }

  @Override
  public Optional<DeviceRecord> findDevice(String deviceId) {
    return Optional.ofNullable(deviceMapper.selectById(deviceId)).map(MyBatisDevicePairingStore::toDevice);
  }

  @Override
  public List<DeviceRecord> findDevicesByPatient(UUID patientId) {
    return deviceMapper.selectList(
            new LambdaQueryWrapper<DevicePo>()
                .eq(DevicePo::getPatientId, patientId)
                .last("limit 2"))
        .stream().map(MyBatisDevicePairingStore::toDevice).toList();
  }

  @Override
  public Optional<DeviceRecord> lockDevice(String deviceId) {
    DevicePo po =
        deviceMapper.selectOne(
            new LambdaQueryWrapper<DevicePo>().eq(DevicePo::getId, deviceId).last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toDevice);
  }

  @Override
  public void insertDevice(
      String deviceId,
      DeviceKind kind,
      String model,
      int slotCount,
      String fingerprint,
      Instant now) {
    var po = new DevicePo();
    po.setId(deviceId);
    po.setPatientId(null);
    po.setBindingEpoch(1L);
    po.setAppliedPlanVersion(null);
    po.setDeviceKind(kind.name());
    po.setDeviceModel(model);
    po.setSlotCount(slotCount);
    po.setDeviceFingerprint(fingerprint);
    po.setStatus("ACTIVE");
    po.setCreatedAt(now);
    deviceMapper.insert(po);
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
    String rawKind = kind == null ? null : kind.name();
    if (clearAppliedPlanVersion) {
      deviceMapper.updateBindingPointerClearApplied(
          deviceId, patientId, bindingEpoch, rawKind, model, fingerprint);
    } else {
      deviceMapper.updateBindingPointerKeepApplied(
          deviceId, patientId, bindingEpoch, rawKind, model, fingerprint);
    }
  }

  @Override
  public Optional<DeviceBindingRecord> findActiveBindingByDevice(String deviceId) {
    DeviceBindingPo po =
        bindingMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingPo>()
                .eq(DeviceBindingPo::getDeviceId, deviceId)
                .isNull(DeviceBindingPo::getUnboundAt));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toBinding);
  }

  @Override
  public Optional<DeviceBindingRecord> lockActiveBindingByDevice(String deviceId) {
    DeviceBindingPo po =
        bindingMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingPo>()
                .eq(DeviceBindingPo::getDeviceId, deviceId)
                .isNull(DeviceBindingPo::getUnboundAt)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toBinding);
  }

  @Override
  public Optional<DeviceBindingRecord> findActiveBindingByPatient(UUID patientId) {
    DeviceBindingPo po =
        bindingMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingPo>()
                .eq(DeviceBindingPo::getPatientId, patientId)
                .isNull(DeviceBindingPo::getUnboundAt));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toBinding);
  }

  @Override
  public long findMaxBindingEpoch(String deviceId) {
    return bindingMapper.findMaxBindingEpoch(deviceId);
  }

  @Override
  public void insertBinding(
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      UUID patientId,
      UUID boundBy,
      Instant boundAt) {
    var po = new DeviceBindingPo();
    po.setId(bindingId);
    po.setDeviceId(deviceId);
    po.setBindingEpoch(bindingEpoch);
    po.setPatientId(patientId);
    po.setBoundBy(boundBy);
    po.setBoundAt(boundAt);
    bindingMapper.insert(po);
  }

  @Override
  public void closeActiveBinding(UUID bindingId, UUID unboundBy, Instant unboundAt) {
    bindingMapper.closeActiveBinding(bindingId, unboundBy, unboundAt);
  }

  @Override
  public void cancelPendingPairingSessions(String deviceId) {
    pairingSessionMapper.update(
        null,
        new LambdaUpdateWrapper<DevicePairingSessionPo>()
            .eq(DevicePairingSessionPo::getDeviceId, deviceId)
            .eq(DevicePairingSessionPo::getStatus, PairingSessionStatus.PENDING.name())
            .set(DevicePairingSessionPo::getStatus, PairingSessionStatus.CANCELLED.name()));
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
    var po = new DevicePairingSessionPo();
    po.setId(id);
    po.setDeviceId(deviceId);
    po.setDeviceKind(deviceKind.name());
    po.setDeviceModel(deviceModel);
    po.setSlotCount(slotCount);
    po.setDeviceFingerprint(fingerprint);
    po.setPairingTokenDigest(pairingTokenDigest);
    po.setShortCodeDigest(shortCodeDigest);
    po.setClaimTokenDigest(claimTokenDigest);
    po.setStatus(PairingSessionStatus.PENDING.name());
    po.setCreatedAt(createdAt);
    po.setExpiresAt(expiresAt);
    pairingSessionMapper.insert(po);
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionById(UUID pairingId) {
    return Optional.ofNullable(pairingSessionMapper.selectById(pairingId))
        .map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionById(UUID pairingId) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getId, pairingId)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByTokenDigest(String pairingTokenDigest) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getPairingTokenDigest, pairingTokenDigest));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionByTokenDigest(String pairingTokenDigest) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getPairingTokenDigest, pairingTokenDigest)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByShortCodeDigest(
      String shortCodeDigest) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getShortCodeDigest, shortCodeDigest));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionByShortCodeDigest(
      String shortCodeDigest) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getShortCodeDigest, shortCodeDigest)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByIdempotencyKey(
      UUID confirmedBy, String idempotencyKey) {
    DevicePairingSessionPo po =
        pairingSessionMapper.selectOne(
            new LambdaQueryWrapper<DevicePairingSessionPo>()
                .eq(DevicePairingSessionPo::getConfirmedBy, confirmedBy)
                .eq(DevicePairingSessionPo::getConfirmIdempotencyKey, idempotencyKey));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toPairingSession);
  }

  @Override
  public void markPairingExpired(UUID pairingId) {
    pairingSessionMapper.update(
        null,
        new LambdaUpdateWrapper<DevicePairingSessionPo>()
            .eq(DevicePairingSessionPo::getId, pairingId)
            .eq(DevicePairingSessionPo::getStatus, PairingSessionStatus.PENDING.name())
            .set(DevicePairingSessionPo::getStatus, PairingSessionStatus.EXPIRED.name()));
  }

  @Override
  public void markPairingCancelled(UUID pairingId) {
    pairingSessionMapper.update(
        null,
        new LambdaUpdateWrapper<DevicePairingSessionPo>()
            .eq(DevicePairingSessionPo::getId, pairingId)
            .eq(DevicePairingSessionPo::getStatus, PairingSessionStatus.PENDING.name())
            .set(DevicePairingSessionPo::getStatus, PairingSessionStatus.CANCELLED.name()));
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
    pairingSessionMapper.markConfirmed(
        pairingId,
        targetPatientId,
        confirmedBy,
        confirmIdempotencyKey,
        confirmedBindingId,
        confirmedEpoch,
        confirmedAt,
        claimExpiresAt);
  }

  @Override
  public void markPairingClaimed(UUID pairingId, UUID claimedSessionId, Instant claimedAt) {
    pairingSessionMapper.markClaimed(pairingId, claimedSessionId, claimedAt);
  }

  @Override
  public Optional<DeviceAuthSessionRecord> findAuthSessionById(UUID sessionId) {
    return Optional.ofNullable(authSessionMapper.selectById(sessionId))
        .map(MyBatisDevicePairingStore::toAuthSession);
  }

  @Override
  public Optional<DeviceAuthSessionRecord> lockActiveAuthSessionByDevice(String deviceId) {
    DeviceAuthSessionPo po =
        authSessionMapper.selectOne(
            new LambdaQueryWrapper<DeviceAuthSessionPo>()
                .eq(DeviceAuthSessionPo::getDeviceId, deviceId)
                .isNull(DeviceAuthSessionPo::getRevokedAt)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toAuthSession);
  }

  @Override
  public void insertAuthSession(
      UUID sessionId, String deviceId, long bindingEpoch, UUID createdBy, Instant createdAt) {
    var po = new DeviceAuthSessionPo();
    po.setId(sessionId);
    po.setDeviceId(deviceId);
    po.setBindingEpoch(bindingEpoch);
    po.setCreatedBy(createdBy);
    po.setCreatedAt(createdAt);
    authSessionMapper.insert(po);
  }

  @Override
  public void revokeActiveAuthSessionsForDevice(
      String deviceId, UUID revokedBy, Instant revokedAt, String reason) {
    authSessionMapper.revokeActiveByDevice(deviceId, revokedBy, revokedAt, reason);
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
    var po = new DeviceWsTicketPo();
    po.setId(ticketId);
    po.setDeviceId(deviceId);
    po.setSessionId(sessionId);
    po.setBindingEpoch(bindingEpoch);
    po.setTicketDigest(ticketDigest);
    po.setCreatedAt(createdAt);
    po.setExpiresAt(expiresAt);
    wsTicketMapper.insert(po);
  }

  @Override
  public Optional<WsTicketRecord> consumeWsTicket(
      String deviceId, String ticketDigest, Instant now) {
    DeviceWsTicketPo po = wsTicketMapper.consume(deviceId, ticketDigest, now);
    if (po == null) {
      return Optional.empty();
    }
    return Optional.of(
        new WsTicketRecord(
            po.getId(),
            po.getDeviceId(),
            po.getSessionId(),
            po.getBindingEpoch(),
            po.getCreatedAt(),
            po.getExpiresAt(),
            po.getConsumedAt()));
  }

  @Override
  public Optional<BindingConfirmationRecord> findConfirmation(UUID actorId, String idempotencyKey) {
    DeviceBindingConfirmationPo po =
        confirmationMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingConfirmationPo>()
                .eq(DeviceBindingConfirmationPo::getActorId, actorId)
                .eq(DeviceBindingConfirmationPo::getIdempotencyKey, idempotencyKey));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toConfirmation);
  }

  @Override
  public boolean tryInsertPendingConfirmation(
      UUID id,
      UUID actorId,
      String idempotencyKey,
      UUID patientId,
      String requestFingerprint,
      Instant now) {
    return confirmationMapper.tryInsertPending(
            id, actorId, idempotencyKey, patientId, requestFingerprint, now)
        > 0;
  }

  @Override
  public boolean tryInsertCancelledConfirmation(
      UUID id, UUID actorId, String idempotencyKey, UUID patientId, Instant now) {
    return confirmationMapper.tryInsertCancelled(id, actorId, idempotencyKey, patientId, now) > 0;
  }

  @Override
  public Optional<BindingConfirmationRecord> lockConfirmation(UUID actorId, String idempotencyKey) {
    DeviceBindingConfirmationPo po =
        confirmationMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingConfirmationPo>()
                .eq(DeviceBindingConfirmationPo::getActorId, actorId)
                .eq(DeviceBindingConfirmationPo::getIdempotencyKey, idempotencyKey)
                .last("for update"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toConfirmation);
  }

  @Override
  public Optional<BindingConfirmationRecord> tryLockConfirmationNoWait(
      UUID actorId, String idempotencyKey) {
    DeviceBindingConfirmationPo po =
        confirmationMapper.selectOne(
            new LambdaQueryWrapper<DeviceBindingConfirmationPo>()
                .eq(DeviceBindingConfirmationPo::getActorId, actorId)
                .eq(DeviceBindingConfirmationPo::getIdempotencyKey, idempotencyKey)
                .last("for update nowait"));
    return Optional.ofNullable(po).map(MyBatisDevicePairingStore::toConfirmation);
  }

  @Override
  public void markConfirmationSucceeded(
      UUID confirmationId,
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      Instant boundAt,
      Instant now) {
    confirmationMapper.markSucceeded(confirmationId, bindingId, deviceId, bindingEpoch, boundAt, now);
  }

  private static DeviceRecord toDevice(DevicePo po) {
    return new DeviceRecord(
        po.getId(),
        po.getPatientId(),
        po.getBindingEpoch() == null ? 1L : po.getBindingEpoch(),
        po.getAppliedPlanVersion(),
        po.getDeviceKind() == null ? null : DeviceKind.valueOf(po.getDeviceKind()),
        po.getDeviceModel(),
        po.getSlotCount() == null ? 6 : po.getSlotCount(),
        po.getDeviceFingerprint(),
        po.getStatus(),
        po.getCreatedAt());
  }

  private static DeviceBindingRecord toBinding(DeviceBindingPo po) {
    return new DeviceBindingRecord(
        po.getId(),
        po.getDeviceId(),
        po.getBindingEpoch(),
        po.getPatientId(),
        po.getBoundBy(),
        po.getBoundAt(),
        po.getUnboundBy(),
        po.getUnboundAt());
  }

  private static PairingSessionRecord toPairingSession(DevicePairingSessionPo po) {
    return new PairingSessionRecord(
        po.getId(),
        po.getDeviceId(),
        DeviceKind.valueOf(po.getDeviceKind()),
        po.getDeviceModel(),
        po.getSlotCount(),
        po.getDeviceFingerprint(),
        po.getPairingTokenDigest(),
        po.getShortCodeDigest(),
        po.getClaimTokenDigest(),
        PairingSessionStatus.valueOf(po.getStatus()),
        po.getTargetPatientId(),
        po.getConfirmedBy(),
        po.getConfirmIdempotencyKey(),
        po.getConfirmedBindingId(),
        po.getConfirmedEpoch(),
        po.getClaimedSessionId(),
        po.getCreatedAt(),
        po.getExpiresAt(),
        po.getConfirmedAt(),
        po.getClaimExpiresAt(),
        po.getClaimedAt());
  }

  private static DeviceAuthSessionRecord toAuthSession(DeviceAuthSessionPo po) {
    return new DeviceAuthSessionRecord(
        po.getId(),
        po.getDeviceId(),
        po.getBindingEpoch(),
        po.getCreatedBy(),
        po.getCreatedAt(),
        po.getRevokedAt(),
        po.getRevokedBy(),
        po.getRevocationReason());
  }

  private static BindingConfirmationRecord toConfirmation(DeviceBindingConfirmationPo po) {
    return new BindingConfirmationRecord(
        po.getId(),
        po.getActorId(),
        po.getIdempotencyKey(),
        po.getPatientId(),
        po.getRequestFingerprint(),
        ConfirmationStatus.valueOf(po.getStatus()),
        po.getBindingId(),
        po.getDeviceId(),
        po.getBindingEpoch(),
        po.getBoundAt(),
        po.getRejectionCode(),
        po.getCreatedAt(),
        po.getUpdatedAt());
  }
}
