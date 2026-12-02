package io.github.jingxuhuan.medbox.prescription.internal.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class CandidatePlanPolicyTest {
  private final CandidatePlanPolicy policy = new CandidatePlanPolicy();
  private static final String SOURCE = "合成药物A，每日三次。";

  private CandidatePlanPolicy.Fields fields(String quantity, Integer slot, List<String> times,
      LocalDate start, LocalDate end, String quote) {
    return new CandidatePlanPolicy.Fields("合成药物A", quantity, "片", "口服", "每日三次",
        3, times, start, end, slot, quote);
  }

  @Test
  void unknownFactsRemainReviewItemsWithoutInventingSchedule() {
    var fields = fields(null, null, List.of(), null, null, SOURCE);
    var result = policy.validate(List.of(fields), SOURCE);
    assertTrue(result.violations().isEmpty());
    assertTrue(result.reviewIssues().stream().anyMatch(i -> i.path().endsWith(".times")));
    assertTrue(result.reviewIssues().stream().anyMatch(i -> i.path().endsWith(".dose.quantity")));
    assertNull(fields.quantity());
    assertTrue(fields.times().isEmpty());
  }

  @Test
  void rejectsNonPositiveAndNonDecimalQuantities() {
    for (String quantity : List.of("0", "-1", "1e3", "NaN", "1000000000")) {
      var result = policy.validate(List.of(fields(quantity, 2, List.of(), null, null, SOURCE)), SOURCE);
      assertTrue(result.violations().stream().anyMatch(i -> i.code().equals("INVALID_QUANTITY")));
    }
  }

  @Test
  void rejectsFabricatedSourceInvalidSlotTimesAndDateOrder() {
    var result = policy.validate(List.of(fields("1", 7, List.of("25:00"),
        LocalDate.of(2026, 12, 9), LocalDate.of(2026, 12, 3), "合成药物A，虚构原文")), SOURCE);
    var codes = result.violations().stream().map(CandidatePlanPolicy.Issue::code).toList();
    assertTrue(codes.containsAll(List.of("UNVERIFIED_SOURCE", "INVALID_SLOT",
        "INVALID_TIMES", "INVALID_DATE_RANGE")));
  }

  @Test
  void incompleteExplicitTimesNeedReviewRatherThanAutomaticCompletion() {
    var result = policy.validate(List.of(fields("1", 2, List.of("08:00", "20:00"),
        null, null, SOURCE)), SOURCE);
    assertTrue(result.violations().isEmpty());
    assertTrue(result.reviewIssues().stream().anyMatch(i -> i.code().equals("REVIEW_SCHEDULE")));
  }
}
