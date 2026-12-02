package io.github.jingxuhuan.medbox.prescription.external;

import java.util.List;

public record CandidateValidation(List<Issue> violations, List<Issue> reviewIssues) {
  public CandidateValidation {
    violations = List.copyOf(violations);
    reviewIssues = List.copyOf(reviewIssues);
  }

  public boolean valid() {
    return violations.isEmpty();
  }

  public record Issue(String code, String path, String message) {}
}
