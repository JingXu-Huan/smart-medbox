package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import io.github.jingxuhuan.medbox.agent.external.ExtractionRequest;
import io.github.jingxuhuan.medbox.agent.internal.application.CandidateCodec;
import io.github.jingxuhuan.medbox.prescription.external.CandidateValidation;
import io.github.jingxuhuan.medbox.prescription.external.MedicationPlanCandidate;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

@Component
class JsonCandidateCodec implements CandidateCodec {
  private static final Set<String> ROOT = Set.of("medications", "warnings");
  private static final Set<String> ITEM = Set.of("name", "strength", "dose", "route",
      "frequencyText", "timesPerDay", "times", "startDate", "endDate", "slot",
      "instructions", "sourceQuote");
  private final JsonMapper json;

  JsonCandidateCodec(JsonMapper json) {
    this.json = json.rebuild().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
  }

  @Override
  public MedicationPlanCandidate decode(String arguments, ExtractionRequest request) {
    final Map<?, ?> root;
    try {
      root = object(json.readValue(arguments, Map.class), ROOT, "$");
    } catch (RuntimeException invalid) {
      throw new InvalidArguments("$");
    }
    var medications = new ArrayList<MedicationPlanCandidate.Medication>();
    var items = list(root.get("medications"), "medications", 32);
    for (int i = 0; i < items.size(); i++) {
      String p = "medications[" + i + "]";
      var item = object(items.get(i), ITEM, p);
      var dose = object(item.get("dose"), Set.of("quantity", "unit"), p + ".dose");
      medications.add(new MedicationPlanCandidate.Medication(
          text(item.get("name"), p + ".name", 120, false),
          text(item.get("strength"), p + ".strength", 200, true),
          new MedicationPlanCandidate.Dose(
              text(dose.get("quantity"), p + ".dose.quantity", 32, true),
              text(dose.get("unit"), p + ".dose.unit", 32, true)),
          text(item.get("route"), p + ".route", 200, true),
          text(item.get("frequencyText"), p + ".frequencyText", 400, true),
          integer(item.get("timesPerDay"), p + ".timesPerDay"),
          strings(item.get("times"), p + ".times", 48, 5),
          date(item.get("startDate"), p + ".startDate"),
          date(item.get("endDate"), p + ".endDate"),
          integer(item.get("slot"), p + ".slot"),
          text(item.get("instructions"), p + ".instructions", 1000, true),
          text(item.get("sourceQuote"), p + ".sourceQuote", 2000, false)));
    }
    return new MedicationPlanCandidate("1.0", request.timezone(), request.referenceDate(),
        medications, strings(root.get("warnings"), "warnings", 32, 512));
  }

  @Override
  public String feedback(String code, List<CandidateValidation.Issue> issues) {
    return json.writeValueAsString(Map.of("accepted", false, "code", code, "issues", issues));
  }

  private Map<?, ?> object(Object value, Set<String> keys, String path) {
    if (!(value instanceof Map<?, ?> object) || !object.keySet().equals(keys)) {
      throw new InvalidArguments(path);
    }
    return object;
  }

  private List<?> list(Object value, String path, int max) {
    if (!(value instanceof List<?> list) || list.size() > max) throw new InvalidArguments(path);
    return list;
  }

  private List<String> strings(Object value, String path, int max, int length) {
    var values = list(value, path, max);
    var result = new ArrayList<String>();
    for (Object entry : values) result.add(text(entry, path, length, false));
    return List.copyOf(result);
  }

  private String text(Object value, String path, int max, boolean nullable) {
    if (value == null && nullable) return null;
    if (!(value instanceof String text) || text.length() > max) throw new InvalidArguments(path);
    return text;
  }

  private Integer integer(Object value, String path) {
    if (value == null) return null;
    if (value instanceof Integer integer) return integer;
    throw new InvalidArguments(path);
  }

  private LocalDate date(Object value, String path) {
    var text = text(value, path, 10, true);
    if (text == null) return null;
    if (!text.matches("\\d{4}-\\d{2}-\\d{2}")) throw new InvalidArguments(path);
    try {
      return LocalDate.parse(text);
    } catch (DateTimeParseException invalid) {
      throw new InvalidArguments(path);
    }
  }
}
