package io.github.jingxuhuan.medbox.prescription.internal.application;

import io.github.jingxuhuan.medbox.prescription.external.CandidatePlanValidator;
import io.github.jingxuhuan.medbox.prescription.external.CandidateValidation;
import io.github.jingxuhuan.medbox.prescription.external.MedicationPlanCandidate;
import io.github.jingxuhuan.medbox.prescription.internal.domain.CandidatePlanPolicy;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
class CandidatePlanValidationService implements CandidatePlanValidator {
  private final CandidatePlanPolicy policy = new CandidatePlanPolicy();

  @Override
  public CandidateValidation validate(MedicationPlanCandidate candidate, String sourceText) {
    if (candidate == null || sourceText == null) {
      return new CandidateValidation(
          List.of(new CandidateValidation.Issue("INVALID_CANDIDATE", "candidate",
              "Candidate and source are required")), List.of());
    }
    var fields = candidate.medications().stream().map(m -> new CandidatePlanPolicy.Fields(
        m.name(), m.dose() == null ? null : m.dose().quantity(),
        m.dose() == null ? null : m.dose().unit(), m.route(), m.frequencyText(),
        m.timesPerDay(), m.times(), m.startDate(), m.endDate(), m.slot(), m.sourceQuote())).toList();
    var result = policy.validate(fields, sourceText);
    return new CandidateValidation(result.violations().stream().map(this::map).toList(),
        result.reviewIssues().stream().map(this::map).toList());
  }

  private CandidateValidation.Issue map(CandidatePlanPolicy.Issue issue) {
    return new CandidateValidation.Issue(issue.code(), issue.path(), issue.message());
  }
}
