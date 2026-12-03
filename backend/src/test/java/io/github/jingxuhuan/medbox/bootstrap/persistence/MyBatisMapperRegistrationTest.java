package io.github.jingxuhuan.medbox.bootstrap.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.metadata.TableInfo;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceAuthSessionMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceAuthSessionPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingConfirmationMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingConfirmationPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceBindingPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceManagementMapper;
import io.github.jingxuhuan.medbox.event.internal.infra.persistence.FollowUpMapper;
import io.github.jingxuhuan.medbox.prescription.internal.infra.persistence.ManagementPlanMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePairingSessionMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePairingSessionPo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DevicePo;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceWsTicketMapper;
import io.github.jingxuhuan.medbox.device.internal.infra.persistence.DeviceWsTicketPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AccountAuthorizationMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AppUserPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AuthSessionMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.AuthSessionPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserLoginIdentifierMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserLoginIdentifierPo;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserPasswordCredentialMapper;
import io.github.jingxuhuan.medbox.identity.internal.infra.persistence.UserPasswordCredentialPo;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Verifies MyBatis-Plus mapper SQL parsing, PO table metadata, and UUID handler registration. */
class MyBatisMapperRegistrationTest {
  @Test
  void allIdentityAndDeviceMappersParseAndBindTableMetadataCleanly() {
    var config = new MybatisConfiguration();
    config.setMapUnderscoreToCamelCase(true);
    config.getTypeHandlerRegistry().register(UUID.class, new PostgresUuidTypeHandler());

    List<Class<?>> mappers =
        List.of(
            AppUserMapper.class,
            UserLoginIdentifierMapper.class,
            UserPasswordCredentialMapper.class,
            AuthSessionMapper.class,
            AccountAuthorizationMapper.class,
            DeviceMapper.class,
            DeviceManagementMapper.class,
            FollowUpMapper.class,
            ManagementPlanMapper.class,
            DeviceBindingMapper.class,
            DevicePairingSessionMapper.class,
            DeviceAuthSessionMapper.class,
            DeviceWsTicketMapper.class,
            DeviceBindingConfirmationMapper.class);

    for (Class<?> mapper : mappers) {
      config.addMapper(mapper);
      assertTrue(config.hasMapper(mapper), "Mapper should register: " + mapper.getSimpleName());
    }

    Map<Class<?>, String> expectedTables =
        Map.ofEntries(
            Map.entry(AppUserPo.class, "app_user"),
            Map.entry(UserLoginIdentifierPo.class, "user_login_identifier"),
            Map.entry(UserPasswordCredentialPo.class, "user_password_credential"),
            Map.entry(AuthSessionPo.class, "auth_session"),
            Map.entry(DevicePo.class, "device"),
            Map.entry(DeviceManagementMapper.ReminderRow.class, "device_reminder_preference"),
            Map.entry(FollowUpMapper.IssueRow.class, "follow_up_issue"),
            Map.entry(ManagementPlanMapper.ScheduleRow.class, "management_schedule"),
            Map.entry(DeviceBindingPo.class, "device_binding"),
            Map.entry(DevicePairingSessionPo.class, "device_pairing_session"),
            Map.entry(DeviceAuthSessionPo.class, "device_auth_session"),
            Map.entry(DeviceWsTicketPo.class, "device_ws_ticket"),
            Map.entry(DeviceBindingConfirmationPo.class, "device_binding_confirmation"));

    expectedTables.forEach(
        (poClass, tableName) -> {
          TableInfo info = TableInfoHelper.getTableInfo(poClass);
          assertNotNull(info, "TableInfo missing for " + poClass.getSimpleName());
          assertEquals(tableName, info.getTableName());
          assertNotNull(info.getKeyColumn(), "Primary key missing for " + poClass.getSimpleName());
        });

    assertTrue(
        config.getTypeHandlerRegistry().hasTypeHandler(UUID.class),
        "UUID TypeHandler must be registered");
  }
}
