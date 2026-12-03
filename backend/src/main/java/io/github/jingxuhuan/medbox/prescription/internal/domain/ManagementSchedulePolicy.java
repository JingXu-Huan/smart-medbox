package io.github.jingxuhuan.medbox.prescription.internal.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Framework-free validation and explicit treatment of daylight-saving transitions. */
public final class ManagementSchedulePolicy {
  private ManagementSchedulePolicy() {}

  public static String text(String value, int limit, boolean required) {
    String result = value == null ? "" : value.strip();
    if ((required && result.isEmpty()) || result.length() > limit) fail("INVALID_PLAN");
    return result;
  }

  public static ZoneId zone(String value) {
    if (value == null || !ZoneId.getAvailableZoneIds().contains(value)) fail("INVALID_TIMEZONE");
    return ZoneId.of(value);
  }

  public static void medication(String quantity, String unit, Integer slot, List<String> times,
      Integer timesPerDay, LocalDate start, LocalDate end) {
    if (quantity == null || !quantity.matches("[0-9]{1,9}(\\.[0-9]{1,6})?")
        || new BigDecimal(quantity).signum() <= 0) fail("INVALID_DOSE");
    if (!Set.of("片", "粒", "袋", "滴", "ml").contains(unit == null ? "" : unit)) fail("INVALID_UNIT");
    if (slot == null || slot < 1 || slot > 6) fail("INVALID_SLOT");
    if (times == null || times.isEmpty() || times.size() > 24
        || timesPerDay == null || timesPerDay != times.size()) fail("INVALID_TIMES");
    Set<String> unique = new HashSet<>();
    for (String time : times) {
      if (time == null || !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]") || !unique.add(time)) {
        fail("INVALID_TIMES");
      }
    }
    if (start == null || end == null || end.isBefore(start)
        || ChronoUnit.DAYS.between(start, end) > 366) fail("INVALID_DATES");
  }

  public static void deviceMedication(String kind, String quantity, String unit) {
    if (kind == null || kind.isBlank()) fail("MEDICINE_KIND_REQUIRED");
    String expected = switch (kind) {
      case "tablet", "oval", "triangle", "pinkTablet" -> "片";
      case "capsule", "softgel" -> "粒";
      default -> throw new IllegalArgumentException("UNSUPPORTED_DEVICE_MEDICATION");
    };
    BigDecimal amount = new BigDecimal(quantity);
    if (!expected.equals(unit) || amount.stripTrailingZeros().scale() > 0
        || amount.compareTo(BigDecimal.valueOf(6)) > 0) fail("UNSUPPORTED_DEVICE_MEDICATION");
  }

  public static Instant occurrence(LocalDate date, String time, ZoneId zone) {
    var local = date.atTime(LocalTime.parse(time));
    var offsets = zone.getRules().getValidOffsets(local);
    if (offsets.size() != 1) fail("AMBIGUOUS_SCHEDULE_TIME");
    return local.toInstant(offsets.getFirst());
  }

  private static void fail(String code) { throw new IllegalArgumentException(code); }
}
