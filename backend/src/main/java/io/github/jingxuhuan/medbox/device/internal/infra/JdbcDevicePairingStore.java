package io.github.jingxuhuan.medbox.device.internal.infra;

import io.github.jingxuhuan.medbox.device.internal.application.DevicePairingStore;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceKind;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceAuthSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceBindingRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.DeviceRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.PairingSessionRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceRecords.WsTicketRecord;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingSessionStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class JdbcDevicePairingStore implements DevicePairingStore {
  private static final String DEVICE_COLS = """
      id, patient_id, binding_epoch, applied_plan_version,
      device_kind, device_model, slot_count, device_fingerprint, status, created_at
      """;
  private static final String BINDING_COLS = """
      id, device_id, binding_epoch, patient_id, bound_by, bound_at, unbound_by, unbound_at
      """;
  private static final String PAIRING_COLS = """
      id, device_id, device_kind, device_model, slot_count, device_fingerprint,
      pairing_token_digest, short_code_digest, claim_token_digest, status,
      target_patient_id, confirmed_by, confirm_idempotency_key,
      confirmed_binding_id, confirmed_epoch, claimed_session_id,
      created_at, expires_at, confirmed_at, claim_expires_at, claimed_at
      """;
  private static final String AUTH_SESSION_COLS = """
      id, device_id, binding_epoch, created_by, created_at,
      revoked_at, revoked_by, revocation_reason
      """;

  private final JdbcTemplate jdbc;

  JdbcDevicePairingStore(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public Optional<DeviceRecord> findDevice(String deviceId) {
    return jdbc.query(
            "select " + DEVICE_COLS + " from device where id = ?",
            JdbcDevicePairingStore::mapDevice,
            deviceId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<DeviceRecord> lockDevice(String deviceId) {
    return jdbc.query(
            "select " + DEVICE_COLS + " from device where id = ? for update",
            JdbcDevicePairingStore::mapDevice,
            deviceId)
        .stream()
        .findFirst();
  }

  @Override
  public void insertDevice(
      String deviceId,
      DeviceKind kind,
      String model,
      int slotCount,
      String fingerprint,
      Instant now) {
    jdbc.update(
        """
        insert into device
          (id, patient_id, binding_epoch, applied_plan_version,
           device_kind, device_model, slot_count, device_fingerprint, status, created_at)
        values (?, null, 1, null, ?, ?, ?, ?, 'ACTIVE', ?)
        """,
        deviceId,
        kind.name(),
        model,
        slotCount,
        fingerprint,
        timestamp(now));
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
    if (clearAppliedPlanVersion) {
      jdbc.update(
          """
          update device
          set patient_id = ?,
              binding_epoch = ?,
              applied_plan_version = null,
              device_kind = coalesce(device_kind, ?),
              device_model = coalesce(?, device_model),
              device_fingerprint = coalesce(?, device_fingerprint)
          where id = ?
          """,
          patientId,
          bindingEpoch,
          kind == null ? null : kind.name(),
          model,
          fingerprint,
          deviceId);
    } else {
      jdbc.update(
          """
          update device
          set patient_id = ?,
              binding_epoch = ?,
              device_kind = coalesce(device_kind, ?),
              device_model = coalesce(?, device_model),
              device_fingerprint = coalesce(?, device_fingerprint)
          where id = ?
          """,
          patientId,
          bindingEpoch,
          kind == null ? null : kind.name(),
          model,
          fingerprint,
          deviceId);
    }
  }

  @Override
  public Optional<DeviceBindingRecord> findActiveBindingByDevice(String deviceId) {
    return jdbc.query(
            "select " + BINDING_COLS + " from device_binding where device_id = ? and unbound_at is null",
            JdbcDevicePairingStore::mapBinding,
            deviceId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<DeviceBindingRecord> lockActiveBindingByDevice(String deviceId) {
    return jdbc.query(
            "select "
                + BINDING_COLS
                + " from device_binding where device_id = ? and unbound_at is null for update",
            JdbcDevicePairingStore::mapBinding,
            deviceId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<DeviceBindingRecord> findActiveBindingByPatient(UUID patientId) {
    return jdbc.query(
            "select "
                + BINDING_COLS
                + " from device_binding where patient_id = ? and unbound_at is null",
            JdbcDevicePairingStore::mapBinding,
            patientId)
        .stream()
        .findFirst();
  }

  @Override
  public long findMaxBindingEpoch(String deviceId) {
    Long max =
        jdbc.queryForObject(
            "select coalesce(max(binding_epoch), 0) from device_binding where device_id = ?",
            Long.class,
            deviceId);
    return max == null ? 0L : max;
  }

  @Override
  public void insertBinding(
      UUID bindingId,
      String deviceId,
      long bindingEpoch,
      UUID patientId,
      UUID boundBy,
      Instant boundAt) {
    jdbc.update(
        """
        insert into device_binding
          (id, device_id, binding_epoch, patient_id, bound_by, bound_at)
        values (?, ?, ?, ?, ?, ?)
        """,
        bindingId,
        deviceId,
        bindingEpoch,
        patientId,
        boundBy,
        timestamp(boundAt));
  }

  @Override
  public void closeActiveBinding(UUID bindingId, UUID unboundBy, Instant unboundAt) {
    jdbc.update(
        """
        update device_binding
        set unbound_by = ?, unbound_at = greatest(bound_at, ?)
        where id = ? and unbound_at is null
        """,
        unboundBy,
        timestamp(unboundAt),
        bindingId);
  }

  @Override
  public void cancelPendingPairingSessions(String deviceId) {
    jdbc.update(
        """
        update device_pairing_session
        set status = 'CANCELLED'
        where device_id = ? and status = 'PENDING'
        """,
        deviceId);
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
    jdbc.update(
        """
        insert into device_pairing_session
          (id, device_id, device_kind, device_model, slot_count, device_fingerprint,
           pairing_token_digest, short_code_digest, claim_token_digest,
           status, created_at, expires_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
        """,
        id,
        deviceId,
        deviceKind.name(),
        deviceModel,
        slotCount,
        fingerprint,
        pairingTokenDigest,
        shortCodeDigest,
        claimTokenDigest,
        timestamp(createdAt),
        timestamp(expiresAt));
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionById(UUID pairingId) {
    return jdbc.query(
            "select " + PAIRING_COLS + " from device_pairing_session where id = ?",
            JdbcDevicePairingStore::mapPairingSession,
            pairingId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionById(UUID pairingId) {
    return jdbc.query(
            "select " + PAIRING_COLS + " from device_pairing_session where id = ? for update",
            JdbcDevicePairingStore::mapPairingSession,
            pairingId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByTokenDigest(String pairingTokenDigest) {
    return jdbc.query(
            "select "
                + PAIRING_COLS
                + " from device_pairing_session where pairing_token_digest = ?",
            JdbcDevicePairingStore::mapPairingSession,
            pairingTokenDigest)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionByTokenDigest(String pairingTokenDigest) {
    return jdbc.query(
            "select "
                + PAIRING_COLS
                + " from device_pairing_session where pairing_token_digest = ? for update",
            JdbcDevicePairingStore::mapPairingSession,
            pairingTokenDigest)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByShortCodeDigest(
      String shortCodeDigest) {
    return jdbc.query(
            "select " + PAIRING_COLS + " from device_pairing_session where short_code_digest = ?",
            JdbcDevicePairingStore::mapPairingSession,
            shortCodeDigest)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> lockPairingSessionByShortCodeDigest(
      String shortCodeDigest) {
    return jdbc.query(
            "select "
                + PAIRING_COLS
                + " from device_pairing_session where short_code_digest = ? for update",
            JdbcDevicePairingStore::mapPairingSession,
            shortCodeDigest)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<PairingSessionRecord> findPairingSessionByIdempotencyKey(
      UUID confirmedBy, String idempotencyKey) {
    return jdbc.query(
            "select "
                + PAIRING_COLS
                + " from device_pairing_session where confirmed_by = ? and confirm_idempotency_key = ?",
            JdbcDevicePairingStore::mapPairingSession,
            confirmedBy,
            idempotencyKey)
        .stream()
        .findFirst();
  }

  @Override
  public void markPairingExpired(UUID pairingId) {
    jdbc.update(
        "update device_pairing_session set status = 'EXPIRED' where id = ? and status = 'PENDING'",
        pairingId);
  }

  @Override
  public void markPairingCancelled(UUID pairingId) {
    jdbc.update(
        "update device_pairing_session set status = 'CANCELLED' where id = ? and status = 'PENDING'",
        pairingId);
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
    jdbc.update(
        """
        update device_pairing_session
        set status = 'CONFIRMED',
            target_patient_id = ?,
            confirmed_by = ?,
            confirm_idempotency_key = ?,
            confirmed_binding_id = ?,
            confirmed_epoch = ?,
            confirmed_at = greatest(created_at, ?),
            claim_expires_at = greatest(greatest(created_at, ?) + interval '1 second', ?)
        where id = ? and status = 'PENDING'
        """,
        targetPatientId,
        confirmedBy,
        confirmIdempotencyKey,
        confirmedBindingId,
        confirmedEpoch,
        timestamp(confirmedAt),
        timestamp(confirmedAt),
        timestamp(claimExpiresAt),
        pairingId);
  }

  @Override
  public void markPairingClaimed(UUID pairingId, UUID claimedSessionId, Instant claimedAt) {
    jdbc.update(
        """
        update device_pairing_session
        set status = 'CLAIMED',
            claimed_session_id = ?,
            claimed_at = coalesce(claimed_at, greatest(confirmed_at, ?))
        where id = ? and status in ('CONFIRMED', 'CLAIMED')
        """,
        claimedSessionId,
        timestamp(claimedAt),
        pairingId);
  }

  @Override
  public Optional<DeviceAuthSessionRecord> findAuthSessionById(UUID sessionId) {
    return jdbc.query(
            "select " + AUTH_SESSION_COLS + " from device_auth_session where id = ?",
            JdbcDevicePairingStore::mapAuthSession,
            sessionId)
        .stream()
        .findFirst();
  }

  @Override
  public Optional<DeviceAuthSessionRecord> lockActiveAuthSessionByDevice(String deviceId) {
    return jdbc.query(
            "select "
                + AUTH_SESSION_COLS
                + " from device_auth_session where device_id = ? and revoked_at is null for update",
            JdbcDevicePairingStore::mapAuthSession,
            deviceId)
        .stream()
        .findFirst();
  }

  @Override
  public void insertAuthSession(
      UUID sessionId, String deviceId, long bindingEpoch, UUID createdBy, Instant createdAt) {
    jdbc.update(
        """
        insert into device_auth_session
          (id, device_id, binding_epoch, created_by, created_at)
        values (?, ?, ?, ?, ?)
        """,
        sessionId,
        deviceId,
        bindingEpoch,
        createdBy,
        timestamp(createdAt));
  }

  @Override
  public void revokeActiveAuthSessionsForDevice(
      String deviceId, UUID revokedBy, Instant revokedAt, String reason) {
    jdbc.update(
        """
        update device_auth_session
        set revoked_at = greatest(created_at, ?),
            revoked_by = ?,
            revocation_reason = ?
        where device_id = ? and revoked_at is null
        """,
        timestamp(revokedAt),
        revokedBy,
        reason,
        deviceId);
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
    jdbc.update(
        """
        insert into device_ws_ticket
          (id, device_id, session_id, binding_epoch, ticket_digest, created_at, expires_at)
        values (?, ?, ?, ?, ?, ?, ?)
        """,
        ticketId,
        deviceId,
        sessionId,
        bindingEpoch,
        ticketDigest,
        timestamp(createdAt),
        timestamp(expiresAt));
  }

  @Override
  public Optional<WsTicketRecord> consumeWsTicket(
      String deviceId, String ticketDigest, Instant now) {
    return jdbc.query(
            """
            update device_ws_ticket
            set consumed_at = greatest(created_at, ?)
            where device_id = ?
              and ticket_digest = ?
              and consumed_at is null
              and expires_at > ?
            returning id, device_id, session_id, binding_epoch, created_at, expires_at, consumed_at
            """,
            (rs, row) ->
                new WsTicketRecord(
                    rs.getObject("id", UUID.class),
                    rs.getString("device_id"),
                    rs.getObject("session_id", UUID.class),
                    rs.getLong("binding_epoch"),
                    instant(rs.getTimestamp("created_at")),
                    instant(rs.getTimestamp("expires_at")),
                    instant(rs.getTimestamp("consumed_at"))),
            timestamp(now),
            deviceId,
            ticketDigest,
            timestamp(now))
        .stream()
        .findFirst();
  }

  private static DeviceRecord mapDevice(ResultSet rs, int row) throws SQLException {
    String rawKind = rs.getString("device_kind");
    Long applied = rs.getObject("applied_plan_version", Long.class);
    return new DeviceRecord(
        rs.getString("id"),
        rs.getObject("patient_id", UUID.class),
        rs.getLong("binding_epoch"),
        applied,
        rawKind == null ? null : DeviceKind.valueOf(rawKind),
        rs.getString("device_model"),
        rs.getInt("slot_count"),
        rs.getString("device_fingerprint"),
        rs.getString("status"),
        instant(rs.getTimestamp("created_at")));
  }

  private static DeviceBindingRecord mapBinding(ResultSet rs, int row) throws SQLException {
    return new DeviceBindingRecord(
        rs.getObject("id", UUID.class),
        rs.getString("device_id"),
        rs.getLong("binding_epoch"),
        rs.getObject("patient_id", UUID.class),
        rs.getObject("bound_by", UUID.class),
        instant(rs.getTimestamp("bound_at")),
        rs.getObject("unbound_by", UUID.class),
        instant(rs.getTimestamp("unbound_at")));
  }

  private static PairingSessionRecord mapPairingSession(ResultSet rs, int row) throws SQLException {
    return new PairingSessionRecord(
        rs.getObject("id", UUID.class),
        rs.getString("device_id"),
        DeviceKind.valueOf(rs.getString("device_kind")),
        rs.getString("device_model"),
        rs.getInt("slot_count"),
        rs.getString("device_fingerprint"),
        rs.getString("pairing_token_digest"),
        rs.getString("short_code_digest"),
        rs.getString("claim_token_digest"),
        PairingSessionStatus.valueOf(rs.getString("status")),
        rs.getObject("target_patient_id", UUID.class),
        rs.getObject("confirmed_by", UUID.class),
        rs.getString("confirm_idempotency_key"),
        rs.getObject("confirmed_binding_id", UUID.class),
        rs.getObject("confirmed_epoch", Long.class),
        rs.getObject("claimed_session_id", UUID.class),
        instant(rs.getTimestamp("created_at")),
        instant(rs.getTimestamp("expires_at")),
        instant(rs.getTimestamp("confirmed_at")),
        instant(rs.getTimestamp("claim_expires_at")),
        instant(rs.getTimestamp("claimed_at")));
  }

  private static DeviceAuthSessionRecord mapAuthSession(ResultSet rs, int row) throws SQLException {
    return new DeviceAuthSessionRecord(
        rs.getObject("id", UUID.class),
        rs.getString("device_id"),
        rs.getLong("binding_epoch"),
        rs.getObject("created_by", UUID.class),
        instant(rs.getTimestamp("created_at")),
        instant(rs.getTimestamp("revoked_at")),
        rs.getObject("revoked_by", UUID.class),
        rs.getString("revocation_reason"));
  }

  private static Timestamp timestamp(Instant instant) {
    return instant == null ? null : Timestamp.from(instant);
  }

  private static Instant instant(Timestamp ts) {
    return ts == null ? null : ts.toInstant();
  }
}
