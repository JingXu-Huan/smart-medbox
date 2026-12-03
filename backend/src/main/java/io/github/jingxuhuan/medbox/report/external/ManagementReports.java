package io.github.jingxuhuan.medbox.report.external;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface ManagementReports {
  Today today(UUID actorId, UUID patientId, String timezone);
  Charts charts(UUID actorId, UUID patientId, String timezone, String range);
  record Today(LocalDate date, String timezone, Instant asOf, int totalDailyDoses,
      Integer confirmedDoses, Integer pendingDoses, String dataStatus, String reason) {}
  record Day(LocalDate date, int plannedDoses, Integer confirmedDoses, Integer rate) {}
  record Charts(String range, String timezone, Instant asOf, List<Day> series,
      Integer onTimeRate, Integer consecutiveDays, Integer pendingVerification,
      String dataStatus, String reason) {
    public Charts { series = List.copyOf(series); }
  }
}
