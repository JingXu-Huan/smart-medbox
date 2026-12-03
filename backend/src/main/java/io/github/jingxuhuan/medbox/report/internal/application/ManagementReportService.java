package io.github.jingxuhuan.medbox.report.internal.application;

import io.github.jingxuhuan.medbox.identity.external.ObjectAuthorization;
import io.github.jingxuhuan.medbox.prescription.external.ManagementPlans;
import io.github.jingxuhuan.medbox.report.external.ManagementReports;
import io.github.jingxuhuan.medbox.report.external.ReportRejected;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class ManagementReportService implements ManagementReports {
  private static final String REASON = "DEVICE_CONFIRMATION_NOT_CONNECTED";
  private final ObjectAuthorization authorization;
  private final ManagementPlans plans;
  private final Clock clock;
  ManagementReportService(ObjectAuthorization authorization, ManagementPlans plans, Clock clock) {
    this.authorization = authorization; this.plans = plans; this.clock = clock;
  }
  @Override
  @Transactional(readOnly = true)
  public Today today(UUID actorId, UUID patientId, String timezone) {
    authorization.requirePatientPermission(actorId, patientId, "task.read");
    ZoneId zone = zone(timezone);
    Instant now = clock.instant();
    LocalDate date = now.atZone(zone).toLocalDate();
    var tasks = plans.tasks(actorId, patientId, date.atStartOfDay(zone).toInstant(), date.plusDays(1).atStartOfDay(zone).toInstant());
    return new Today(date, timezone, now, tasks.size(), null, null, "UNAVAILABLE", REASON);
  }
  @Override
  @Transactional(readOnly = true)
  public Charts charts(UUID actorId, UUID patientId, String timezone, String range) {
    authorization.requirePatientPermission(actorId, patientId, "report.read");
    ZoneId zone = zone(timezone);
    int days = switch (range == null ? "" : range) {
      case "7d" -> 7; case "30d" -> 30; default -> throw new ReportRejected("INVALID_RANGE");
    };
    Instant now = clock.instant();
    LocalDate end = now.atZone(zone).toLocalDate().plusDays(1);
    LocalDate start = end.minusDays(days);
    Map<LocalDate, Long> counts = plans.tasks(actorId, patientId, start.atStartOfDay(zone).toInstant(),
        end.atStartOfDay(zone).toInstant()).stream().collect(Collectors.groupingBy(
            task -> task.scheduledAt().atZone(zone).toLocalDate(), Collectors.counting()));
    List<Day> series = start.datesUntil(end).map(date ->
        new Day(date, Math.toIntExact(counts.getOrDefault(date, 0L)), null, null)).toList();
    return new Charts(range, timezone, now, series, null, null, null, "UNAVAILABLE", REASON);
  }
  private static ZoneId zone(String timezone) {
    if (timezone == null || !ZoneId.getAvailableZoneIds().contains(timezone)) throw new ReportRejected("INVALID_TIMEZONE");
    return ZoneId.of(timezone);
  }
}
