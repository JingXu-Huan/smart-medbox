package io.github.jingxuhuan.medbox.prescription.external;

/** Checks a draft without approving, publishing, or persisting it. */
public interface CandidatePlanValidator {
  CandidateValidation validate(MedicationPlanCandidate candidate, String sourceText);
}
