package io.github.jingxuhuan.medbox.identity.internal.infra;

import io.github.jingxuhuan.medbox.identity.external.AuthorizedPatientSummary;
import io.github.jingxuhuan.medbox.identity.external.RoleSummary;
import io.github.jingxuhuan.medbox.identity.internal.application.AccountAuthorizationStore;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class JdbcAccountAuthorizationStore implements AccountAuthorizationStore {
  private final JdbcTemplate jdbc;

  JdbcAccountAuthorizationStore(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public Optional<String> findActiveDisplayName(UUID actorId) {
    return jdbc.query("""
        select display_name from app_user
        where id = ? and status = 'ACTIVE'
        """, (rs, row) -> rs.getString("display_name"), actorId).stream().findFirst();
  }

  @Override
  public List<RoleSummary> findActiveRoles(UUID actorId) {
    return jdbc.query("""
        select distinct r.code, r.display_name
        from user_role_assignment ura
        join app_role r on r.code = ura.role_code
        where ura.user_id = ?
          and ura.revoked_at is null
          and r.enabled = true
        order by r.code asc
        """, (rs, row) -> new RoleSummary(rs.getString("code"), rs.getString("display_name")),
        actorId);
  }

  @Override
  public List<String> findActivePermissions(UUID actorId) {
    return jdbc.query("""
        select distinct p.code
        from user_role_assignment ura
        join app_role r on r.code = ura.role_code
        join role_permission rp on rp.role_code = r.code
        join app_permission p on p.code = rp.permission_code
        where ura.user_id = ?
          and ura.revoked_at is null
          and r.enabled = true
          and p.enabled = true
        order by p.code asc
        """, (rs, row) -> rs.getString("code"), actorId);
  }

  @Override
  public List<AuthorizedPatientSummary> findAuthorizedPatients(UUID actorId) {
    return jdbc.query("""
        select u.id as patient_id, u.display_name, 'SELF' as relationship
        from app_user u
        where u.id = ? and u.status = 'ACTIVE'
        union all
        select p.id as patient_id, p.display_name, 'GUARDIAN' as relationship
        from guardianship g
        join app_user actor on actor.id = g.guardian_id and actor.status = 'ACTIVE'
        join app_user p on p.id = g.patient_id and p.status = 'ACTIVE'
        where g.guardian_id = ? and g.status = 'ACTIVE'
        order by relationship desc, patient_id asc
        """, (rs, row) -> new AuthorizedPatientSummary(
            rs.getObject("patient_id", UUID.class),
            rs.getString("display_name"),
            rs.getString("relationship")),
        actorId, actorId);
  }

  @Override
  public boolean hasActivePermission(UUID actorId, String permissionCode) {
    Integer count = jdbc.queryForObject("""
        select count(*)
        from app_user u
        join user_role_assignment ura on ura.user_id = u.id and ura.revoked_at is null
        join app_role r on r.code = ura.role_code and r.enabled = true
        join role_permission rp on rp.role_code = r.code
        join app_permission p on p.code = rp.permission_code and p.enabled = true
        where u.id = ? and u.status = 'ACTIVE' and p.code = ?
        """, Integer.class, actorId, permissionCode);
    return count != null && count > 0;
  }

  @Override
  public boolean canAccessPatient(UUID actorId, UUID patientId) {
    if (actorId.equals(patientId)) {
      Integer selfCount = jdbc.queryForObject("""
          select count(*) from app_user where id = ? and status = 'ACTIVE'
          """, Integer.class, actorId);
      return selfCount != null && selfCount > 0;
    }
    Integer guardCount = jdbc.queryForObject("""
        select count(*)
        from guardianship g
        join app_user actor on actor.id = g.guardian_id and actor.status = 'ACTIVE'
        join app_user patient on patient.id = g.patient_id and patient.status = 'ACTIVE'
        where g.guardian_id = ? and g.patient_id = ? and g.status = 'ACTIVE'
        """, Integer.class, actorId, patientId);
    return guardCount != null && guardCount > 0;
  }
}
