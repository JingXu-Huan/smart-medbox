package io.github.jingxuhuan.medbox.identity.internal.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.jingxuhuan.medbox.identity.external.AuthenticatedActor;
import io.github.jingxuhuan.medbox.identity.external.AuthenticatedLogin;
import io.github.jingxuhuan.medbox.identity.external.AuthorizationException;
import io.github.jingxuhuan.medbox.identity.external.AuthorizedPatientSummary;
import io.github.jingxuhuan.medbox.identity.external.CurrentAccountProfile;
import io.github.jingxuhuan.medbox.identity.external.LoginSession;
import io.github.jingxuhuan.medbox.identity.external.PasswordLoginCommand;
import io.github.jingxuhuan.medbox.identity.external.RoleSummary;
import tools.jackson.databind.ObjectMapper;
import io.github.jingxuhuan.medbox.identity.internal.domain.UserAccount;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class ObjectAuthorizationServiceTest {
  private static final Instant NOW = Instant.parse("2026-12-03T08:00:00Z");
  private final AccountAuthorizationStore authzStore = mock(AccountAuthorizationStore.class);
  private final ObjectAuthorizationService authzService =
      new ObjectAuthorizationService(authzStore);

  @Test
  void loadAccountContextDeduplicatesSelfFirstAndSortsPatientsStably() {
    UUID actorId = UUID.fromString("00000000-0000-4000-8000-000000000002");
    UUID wardA = UUID.fromString("00000000-0000-4000-8000-000000000001");
    UUID wardB = UUID.fromString("00000000-0000-4000-8000-000000000003");
    when(authzStore.findActiveDisplayName(actorId)).thenReturn(Optional.of("林女士"));
    when(authzStore.findActiveRoles(actorId))
        .thenReturn(List.of(new RoleSummary("MANAGER", "管理用户")));
    when(authzStore.findActivePermissions(actorId))
        .thenReturn(List.of("device.bind", "device.read"));
    when(authzStore.findAuthorizedPatients(actorId))
        .thenReturn(
            List.of(
                new AuthorizedPatientSummary(wardB, "张爷爷", "GUARDIAN"),
                new AuthorizedPatientSummary(actorId, "林女士", "GUARDIAN"),
                new AuthorizedPatientSummary(actorId, "林女士", "SELF"),
                new AuthorizedPatientSummary(wardA, "张奶奶", "GUARDIAN")));

    var ctx = authzService.loadAccountContext(actorId);

    assertEquals("林女士", ctx.displayName());
    assertEquals(1, ctx.roles().size());
    assertEquals(List.of("device.bind", "device.read"), ctx.permissions());
    assertEquals(3, ctx.patients().size());
    assertEquals(actorId, ctx.patients().get(0).patientId());
    assertEquals("SELF", ctx.patients().get(0).relationship());
    assertEquals(wardA, ctx.patients().get(1).patientId());
    assertEquals(wardB, ctx.patients().get(2).patientId());
  }

  @Test
  void requirePatientPermissionRejectsInactiveOrUnauthorizedActor() {
    UUID actorId = UUID.randomUUID();
    UUID patientId = UUID.randomUUID();
    when(authzStore.findActiveDisplayName(actorId)).thenReturn(Optional.empty());

    var inactive =
        assertThrows(
            AuthorizationException.class,
            () -> authzService.requirePatientPermission(actorId, patientId, "device.bind"));
    assertEquals(AuthorizationException.Code.ACCOUNT_INACTIVE, inactive.code());

    when(authzStore.findActiveDisplayName(actorId)).thenReturn(Optional.of("Active"));
    when(authzStore.hasActivePermission(actorId, "device.bind")).thenReturn(true);
    when(authzStore.canAccessPatient(actorId, patientId)).thenReturn(false);

    var forbidden =
        assertThrows(
            AuthorizationException.class,
            () -> authzService.requirePatientPermission(actorId, patientId, "device.bind"));
    assertEquals(AuthorizationException.Code.FORBIDDEN, forbidden.code());
  }

  @Test
  void loginWithContextRollsBackSessionIfContextLoadFails() {
    var authStore = mock(AuthenticationStore.class);
    var tokens = mock(SessionTokens.class);
    var strategy = mock(LoginStrategy.class);
    var user = new UserAccount(UUID.randomUUID(), "林女士", "ACTIVE", 1);
    var command = new PasswordLoginCommand("lin", "secret");
    var txManager =
        new AbstractPlatformTransactionManager() {
          int commits;
          int rollbacks;

          @Override
          protected Object doGetTransaction() {
            return new Object();
          }

          @Override
          protected void doBegin(Object transaction, TransactionDefinition definition) {}

          @Override
          protected void doCommit(DefaultTransactionStatus status) {
            commits++;
          }

          @Override
          protected void doRollback(DefaultTransactionStatus status) {
            rollbacks++;
          }
        };

    when(strategy.method()).thenReturn("PASSWORD");
    when(strategy.authenticate(command)).thenReturn(Optional.of(user));
    when(tokens.issue()).thenReturn("a".repeat(43));
    when(tokens.digest("a".repeat(43))).thenReturn("b".repeat(64));
    when(authzStore.findActiveRoles(user.id()))
        .thenThrow(new IllegalStateException("context unavailable"));

    var service =
        new AccountAuthenticationService(
            new LoginStrategyRegistry(List.of(strategy)),
            authStore,
            authzService,
            tokens,
            Clock.fixed(NOW, ZoneOffset.UTC),
            new TransactionTemplate(txManager));

    assertThrows(IllegalStateException.class, () -> service.loginWithContext(command));
    assertEquals(0, txManager.commits);
    assertEquals(1, txManager.rollbacks);
  }

  @Test
  void extendedLoginAndMeResponsesRemainBackwardCompatibleWithExistingDtos() {
    var mapper = new ObjectMapper();
    UUID actorId = UUID.randomUUID();
    UUID sessionId = UUID.randomUUID();
    var login =
        new AuthenticatedLogin(
            "a".repeat(43),
            "Bearer",
            NOW.plusSeconds(43200),
            actorId,
            "林女士",
            List.of(new RoleSummary("MANAGER", "管理用户")),
            List.of("device.bind"),
            List.of(new AuthorizedPatientSummary(actorId, "林女士", "SELF")));
    var me =
        new CurrentAccountProfile(
            actorId,
            sessionId,
            "林女士",
            login.roles(),
            login.permissions(),
            login.patients());

    var parsedSession = mapper.readValue(mapper.writeValueAsString(login), LoginSession.class);
    var parsedActor = mapper.readValue(mapper.writeValueAsString(me), AuthenticatedActor.class);

    assertEquals(actorId, parsedSession.actorId());
    assertEquals("Bearer", parsedSession.tokenType());
    assertEquals(actorId, parsedActor.actorId());
    assertEquals(sessionId, parsedActor.sessionId());
    assertEquals("林女士", parsedActor.displayName());
    assertFalse(mapper.writeValueAsString(me).contains("accessToken"));
  }
}
