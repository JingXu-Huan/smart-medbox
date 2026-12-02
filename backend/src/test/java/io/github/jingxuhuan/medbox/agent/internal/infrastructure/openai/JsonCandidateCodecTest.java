package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.agent.external.ExtractionRequest;
import io.github.jingxuhuan.medbox.agent.internal.application.CandidateCodec;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class JsonCandidateCodecTest {
  private final JsonMapper json = JsonMapper.builder().build();
  private final JsonCandidateCodec codec = new JsonCandidateCodec(json);
  private final ExtractionRequest request =
      new ExtractionRequest("合成药物A，每日三次。", "Asia/Shanghai", null);

  private Map<String, Object> arguments() {
    var item = new LinkedHashMap<String, Object>();
    for (String key : List.of("strength", "route", "frequencyText", "timesPerDay",
        "startDate", "endDate", "slot", "instructions")) item.put(key, null);
    item.put("name", "合成药物A");
    var dose = new LinkedHashMap<String, Object>();
    dose.put("quantity", null);
    dose.put("unit", null);
    item.put("dose", dose);
    item.put("times", List.of());
    item.put("sourceQuote", request.sourceText());
    return new LinkedHashMap<>(Map.of("medications", List.of(item), "warnings", List.of()));
  }

  @Test
  void preservesUnknownsAndUsesServerContext() {
    var candidate = codec.decode(json.writeValueAsString(arguments()), request);
    assertEquals("Asia/Shanghai", candidate.timezone());
    assertNull(candidate.referenceDate());
    assertNull(candidate.medications().getFirst().dose().quantity());
    assertTrue(candidate.medications().getFirst().times().isEmpty());
    assertThrows(UnsupportedOperationException.class, () -> candidate.medications().clear());
  }

  @Test
  void rejectsExtraPrivilegesAndTrailingJson() {
    var arguments = arguments();
    arguments.put("approved", true);
    assertThrows(CandidateCodec.InvalidArguments.class,
        () -> codec.decode(json.writeValueAsString(arguments), request));
    assertThrows(CandidateCodec.InvalidArguments.class,
        () -> codec.decode(json.writeValueAsString(arguments()) + " {}", request));
  }
}
