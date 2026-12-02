package io.github.jingxuhuan.medbox.agent.internal.application;

import io.github.jingxuhuan.medbox.agent.external.ExtractionRequest;
import io.github.jingxuhuan.medbox.prescription.external.CandidateValidation;
import io.github.jingxuhuan.medbox.prescription.external.MedicationPlanCandidate;
import java.util.List;

/** JSON stays behind this application port. */
public interface CandidateCodec {
  MedicationPlanCandidate decode(String arguments, ExtractionRequest request);

  String feedback(String code, List<CandidateValidation.Issue> issues);

  final class InvalidArguments extends RuntimeException {
    private final String path;

    public InvalidArguments(String path) {
      super("Invalid tool argument");
      this.path = path;
    }

    public String path() {
      return path;
    }
  }
}
