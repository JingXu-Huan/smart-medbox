package io.github.jingxuhuan.medbox.prescription.internal.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.regex.Pattern;

public final class CandidatePlanPolicy {
  private static final Pattern DECIMAL = Pattern.compile("\\d{1,9}(\\.\\d{1,6})?");
  private static final Pattern TIME = Pattern.compile("(?:[01]\\d|2[0-3]):[0-5]\\d");

  public record Fields(
      String name, String quantity, String unit, String route, String frequencyText,
      Integer timesPerDay, List<String> times, LocalDate startDate, LocalDate endDate,
      Integer slot, String sourceQuote) {}

  public record Issue(String code, String path, String message) {}

  public record Result(List<Issue> violations, List<Issue> reviewIssues) {}

  public Result validate(List<Fields> medications, String sourceText) {
    var errors = new ArrayList<Issue>();
    var review = new ArrayList<Issue>();
    if (medications.isEmpty() || medications.size() > 32) {
      errors.add(new Issue("MEDICATION_COUNT", "medications", "Provide 1 to 32 source medications"));
      return new Result(List.copyOf(errors), List.of());
    }
    for (int i = 0; i < medications.size(); i++) {
      var item = medications.get(i);
      String p = "medications[" + i + "]";
      if (blank(item.name())) {
        errors.add(new Issue("MISSING_NAME", p + ".name", "A source medication name is required"));
      }
      if (blank(item.sourceQuote()) || !sourceText.contains(item.sourceQuote())
          || blank(item.name()) || !item.sourceQuote().contains(item.name())) {
        errors.add(new Issue("UNVERIFIED_SOURCE", p + ".sourceQuote",
            "Quote must be a verbatim source span containing the medication name"));
      }
      if (item.quantity() == null) {
        missing(review, p + ".dose.quantity");
      } else if (!DECIMAL.matcher(item.quantity()).matches()
          || new BigDecimal(item.quantity()).signum() <= 0) {
        errors.add(new Issue("INVALID_QUANTITY", p + ".dose.quantity",
            "Quantity must be a positive plain decimal string"));
      }
      if (blank(item.unit())) missing(review, p + ".dose.unit");
      if (blank(item.route())) missing(review, p + ".route");
      if (blank(item.frequencyText())) missing(review, p + ".frequencyText");
      if (item.timesPerDay() != null && (item.timesPerDay() < 1 || item.timesPerDay() > 48)) {
        errors.add(new Issue("INVALID_FREQUENCY", p + ".timesPerDay",
            "Explicit daily frequency must be between 1 and 48"));
      }
      if (item.times().isEmpty()) missing(review, p + ".times");
      if (item.times().size() > 48
          || item.times().stream().anyMatch(t -> t == null || !TIME.matcher(t).matches())
          || new HashSet<>(item.times()).size() != item.times().size()) {
        errors.add(new Issue("INVALID_TIMES", p + ".times",
            "Use at most 48 distinct source times in HH:mm format"));
      }
      if (item.timesPerDay() != null && !item.times().isEmpty()
          && item.times().size() != item.timesPerDay()) {
        review.add(new Issue("REVIEW_SCHEDULE", p + ".times",
            "Explicit times and daily frequency need human reconciliation"));
      }
      if (item.startDate() == null) missing(review, p + ".startDate");
      if (item.endDate() == null) missing(review, p + ".endDate");
      if (item.startDate() != null && item.endDate() != null
          && item.endDate().isBefore(item.startDate())) {
        errors.add(new Issue("INVALID_DATE_RANGE", p + ".endDate",
            "End date cannot precede start date"));
      }
      if (item.slot() == null) {
        missing(review, p + ".slot");
      } else if (item.slot() < 1 || item.slot() > 6) {
        errors.add(new Issue("INVALID_SLOT", p + ".slot", "Slot must be between 1 and 6"));
      }
    }
    return new Result(List.copyOf(errors), List.copyOf(review));
  }

  private static boolean blank(String value) {
    return value == null || value.isBlank();
  }

  private static void missing(List<Issue> issues, String path) {
    issues.add(new Issue("MISSING_SOURCE_FIELD", path,
        "Not established by the source; human review is required"));
  }
}
