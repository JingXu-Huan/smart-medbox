package io.github.jingxuhuan.medbox.prescription.internal.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;

class ManagementSchedulePolicyTest {
  private static final LocalDate START = LocalDate.of(2026, 12, 3);

  @Test void preservesFixedPointDosesAndRejectsDuplicateOrInvalidTimes() {
    assertDoesNotThrow(() -> ManagementSchedulePolicy.medication("0.125000", "ml", 6,
        List.of("08:00", "19:00"), 2, START, START.plusDays(30)));
    for (String quantity : List.of("0", "-1", "NaN", "1e3", "0.0000001", "1000000000")) {
      assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.medication(quantity,
          "片", 1, List.of("08:00"), 1, START, START));
    }
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.medication("1", "片", 1,
        List.of("08:00", "08:00"), 2, START, START));
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.medication("1", "片", 1,
        List.of("24:00"), 1, START, START));
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.medication("1", "片", 1,
        List.of("08:00"), 1, START, START.minusDays(1)));
  }

  @Test void doesNotSilentlyShiftOrDoubleScheduleDaylightSavingTimes() {
    ZoneId zone = ZoneId.of("America/New_York");
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.occurrence(
        LocalDate.of(2027, 3, 14), "02:30", zone));
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.occurrence(
        LocalDate.of(2027, 11, 7), "01:30", zone));
    assertEquals("2026-12-03T00:00:00Z", ManagementSchedulePolicy.occurrence(
        START, "08:00", ZoneId.of("Asia/Shanghai")).toString());
  }

  @Test void requiresExplicitVirtualMedicineKindAndCompatibleUnits() {
    assertEquals("MEDICINE_KIND_REQUIRED", assertThrows(IllegalArgumentException.class,
        () -> ManagementSchedulePolicy.deviceMedication(null, "1", "片")).getMessage());
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.deviceMedication("tablet", "1", "ml"));
    assertThrows(IllegalArgumentException.class, () -> ManagementSchedulePolicy.deviceMedication("tablet", "0.5", "片"));
    assertDoesNotThrow(() -> ManagementSchedulePolicy.deviceMedication("capsule", "2.000000", "粒"));
  }
}
