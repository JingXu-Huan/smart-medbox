package io.github.jingxuhuan.medbox.prescription.external;

import java.time.LocalDate;
import java.util.List;

/** Unapproved extraction result. Unknown source fields remain null or empty. */
public record MedicationPlanCandidate(
    String schemaVersion,
    String timezone,
    LocalDate referenceDate,
    List<Medication> medications,
    List<String> warnings) {
  public MedicationPlanCandidate {
    medications = List.copyOf(medications);
    warnings = List.copyOf(warnings);
  }

  public record Medication(
      String name,
      String strength,
      Dose dose,
      String route,
      String frequencyText,
      Integer timesPerDay,
      List<String> times,
      LocalDate startDate,
      LocalDate endDate,
      Integer slot,
      String instructions,
      String sourceQuote) {
    public Medication {
      times = List.copyOf(times);
    }
  }

  /** Decimal wire representation; validated using BigDecimal in the domain. */
  public record Dose(String quantity, String unit) {}
}
