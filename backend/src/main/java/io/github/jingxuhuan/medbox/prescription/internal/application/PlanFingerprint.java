package io.github.jingxuhuan.medbox.prescription.internal.application;

public interface PlanFingerprint {
  String hash(Object request);
}
