package io.github.jingxuhuan.medbox.identity.internal.infra.persistence;

import java.util.List;
import java.util.UUID;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface AccountAuthorizationMapper {
  @Select("""
      select distinct r.code, r.display_name
      from user_role_assignment ura
      join app_role r on r.code = ura.role_code
      where ura.user_id = #{actorId}
        and ura.revoked_at is null
        and r.enabled = true
      order by r.code asc
      """)
  List<RoleRow> findActiveRoles(@Param("actorId") UUID actorId);

  @Select("""
      select distinct p.code
      from user_role_assignment ura
      join app_role r on r.code = ura.role_code
      join role_permission rp on rp.role_code = r.code
      join app_permission p on p.code = rp.permission_code
      where ura.user_id = #{actorId}
        and ura.revoked_at is null
        and r.enabled = true
        and p.enabled = true
      order by p.code asc
      """)
  List<String> findActivePermissions(@Param("actorId") UUID actorId);

  @Select("""
      select u.id as patient_id, u.display_name, 'SELF' as relationship
      from app_user u
      where u.id = #{actorId} and u.status = 'ACTIVE'
      union all
      select p.id as patient_id, p.display_name, 'GUARDIAN' as relationship
      from guardianship g
      join app_user actor on actor.id = g.guardian_id and actor.status = 'ACTIVE'
      join app_user p on p.id = g.patient_id and p.status = 'ACTIVE'
      where g.guardian_id = #{actorId} and g.status = 'ACTIVE'
      order by relationship desc, patient_id asc
      """)
  List<AuthorizedPatientRow> findAuthorizedPatients(@Param("actorId") UUID actorId);

  @Select("""
      select count(*)
      from app_user u
      join user_role_assignment ura on ura.user_id = u.id and ura.revoked_at is null
      join app_role r on r.code = ura.role_code and r.enabled = true
      join role_permission rp on rp.role_code = r.code
      join app_permission p on p.code = rp.permission_code and p.enabled = true
      where u.id = #{actorId} and u.status = 'ACTIVE' and p.code = #{permissionCode}
      """)
  int countActivePermission(
      @Param("actorId") UUID actorId, @Param("permissionCode") String permissionCode);

  @Select("""
      select count(*)
      from guardianship g
      join app_user actor on actor.id = g.guardian_id and actor.status = 'ACTIVE'
      join app_user patient on patient.id = g.patient_id and patient.status = 'ACTIVE'
      where g.guardian_id = #{actorId} and g.patient_id = #{patientId} and g.status = 'ACTIVE'
      """)
  int countActiveGuardianship(@Param("actorId") UUID actorId, @Param("patientId") UUID patientId);

  class RoleRow {
    private String code;
    private String displayName;

    public String getCode() {
      return code;
    }

    public void setCode(String code) {
      this.code = code;
    }

    public String getDisplayName() {
      return displayName;
    }

    public void setDisplayName(String displayName) {
      this.displayName = displayName;
    }
  }

  class AuthorizedPatientRow {
    private UUID patientId;
    private String displayName;
    private String relationship;

    public UUID getPatientId() {
      return patientId;
    }

    public void setPatientId(UUID patientId) {
      this.patientId = patientId;
    }

    public String getDisplayName() {
      return displayName;
    }

    public void setDisplayName(String displayName) {
      this.displayName = displayName;
    }

    public String getRelationship() {
      return relationship;
    }

    public void setRelationship(String relationship) {
      this.relationship = relationship;
    }
  }
}
