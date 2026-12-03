package io.github.jingxuhuan.medbox.prescription.external;

public final class PlanRejected extends RuntimeException {
  public PlanRejected(String code) { super(code); }
}
