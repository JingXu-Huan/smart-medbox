package io.github.jingxuhuan.medbox.identity.internal.infra;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import io.github.jingxuhuan.medbox.identity.external.AuthorizedPatientSummary;
import io.github.jingxuhuan.medbox.identity.external.RoleSummary;
import io.github.jingxuhuan.medbox.identity.internal.application.AccountAuthorizationStore;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AccountAuthorizationMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserPo;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class MyBatisAccountAuthorizationStore implements AccountAuthorizationStore {
  private final AppUserMapper appUserMapper;
  private final AccountAuthorizationMapper authorizationMapper;

  MyBatisAccountAuthorizationStore(
      AppUserMapper appUserMapper, AccountAuthorizationMapper authorizationMapper) {
    this.appUserMapper = appUserMapper;
    this.authorizationMapper = authorizationMapper;
  }

  @Override
  public Optional<String> findActiveDisplayName(UUID actorId) {
    AppUserPo user =
        appUserMapper.selectOne(
            new LambdaQueryWrapper<AppUserPo>()
                .select(AppUserPo::getDisplayName)
                .eq(AppUserPo::getId, actorId)
                .eq(AppUserPo::getStatus, "ACTIVE"));
    return Optional.ofNullable(user).map(AppUserPo::getDisplayName);
  }

  @Override
  public List<RoleSummary> findActiveRoles(UUID actorId) {
    return authorizationMapper.findActiveRoles(actorId).stream()
        .map(row -> new RoleSummary(row.getCode(), row.getDisplayName()))
        .toList();
  }

  @Override
  public List<String> findActivePermissions(UUID actorId) {
    return authorizationMapper.findActivePermissions(actorId);
  }

  @Override
  public List<AuthorizedPatientSummary> findAuthorizedPatients(UUID actorId) {
    return authorizationMapper.findAuthorizedPatients(actorId).stream()
        .map(
            row ->
                new AuthorizedPatientSummary(
                    row.getPatientId(), row.getDisplayName(), row.getRelationship()))
        .toList();
  }

  @Override
  public boolean hasActivePermission(UUID actorId, String permissionCode) {
    return authorizationMapper.countActivePermission(actorId, permissionCode) > 0;
  }

  @Override
  public boolean canAccessPatient(UUID actorId, UUID patientId) {
    if (actorId.equals(patientId)) {
      Long count =
          appUserMapper.selectCount(
              new LambdaQueryWrapper<AppUserPo>()
                  .eq(AppUserPo::getId, actorId)
                  .eq(AppUserPo::getStatus, "ACTIVE"));
      return count != null && count > 0;
    }
    return authorizationMapper.countActiveGuardianship(actorId, patientId) > 0;
  }
}
