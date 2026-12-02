package io.github.jingxuhuan.medbox.agent.external;

import io.github.jingxuhuan.medbox.prescription.external.CandidateValidation;
import io.github.jingxuhuan.medbox.prescription.external.MedicationPlanCandidate;
import java.util.List;
import java.util.UUID;

public record ExtractionResult(
    UUID extractionId,
    Status status,
    MedicationPlanCandidate candidate,
    List<CandidateValidation.Issue> reviewIssues,
    String model,
    String promptVersion,
    int turns) {
  public ExtractionResult {
    reviewIssues = List.copyOf(reviewIssues);
  }

  public enum Status {
    PENDING_REVIEW
  }
}
