package io.github.jingxuhuan.medbox.agent.internal.application;

import static org.junit.jupiter.api.Assertions.*;

import io.github.jingxuhuan.medbox.agent.external.ExtractionException;
import io.github.jingxuhuan.medbox.agent.external.ExtractionRequest;
import io.github.jingxuhuan.medbox.agent.external.ExtractionResult;
import io.github.jingxuhuan.medbox.agent.internal.domain.LoopLimits;
import io.github.jingxuhuan.medbox.prescription.external.CandidateValidation;
import io.github.jingxuhuan.medbox.prescription.external.MedicationPlanCandidate;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class AgentLoopTest {
  private static final ExtractionRequest REQUEST =
      new ExtractionRequest("合成药物A，每日三次。", "Asia/Shanghai", null);

  private ModelClient.Turn turn(String id, String name, String arguments) {
    return new ModelClient.Turn(null, List.of(new ModelClient.ToolCall(id, name, arguments)), null);
  }

  private AgentLoop loop(ScriptedModel model, StubCodec codec, int turns) {
    return new AgentLoop(model, codec,
        (candidate, source) -> new CandidateValidation(List.of(),
            List.of(new CandidateValidation.Issue("MISSING_SOURCE_FIELD", "medications[0].times",
                "Human review required"))),
        new LoopLimits(turns, 16000, 4, Duration.ofSeconds(60)));
  }

  @Test
  void repairsArgumentsThroughToolFeedbackAndReturnsOnlyPendingReview() {
    var model = new ScriptedModel(turn("c1", AgentLoop.TOOL, "bad"),
        turn("c2", AgentLoop.TOOL, "valid"));
    var codec = new StubCodec();
    var result = loop(model, codec, 4).extract(REQUEST);
    assertEquals(2, result.turns());
    assertEquals(ExtractionResult.Status.PENDING_REVIEW, result.status());
    assertTrue(result.candidate().medications().getFirst().times().isEmpty());
    assertFalse(result.reviewIssues().isEmpty());
    assertTrue(model.histories.get(1).stream().anyMatch(m ->
        "tool".equals(m.role()) && "c1".equals(m.toolCallId())
            && m.content().contains("INVALID_ARGUMENTS")));
  }

  @Test
  void unknownToolsNeverReachTheCandidateExecutor() {
    var model = new ScriptedModel(turn("c1", "run_sql", "DROP DATABASE"),
        turn("c2", AgentLoop.TOOL, "valid"));
    var codec = new StubCodec();
    loop(model, codec, 4).extract(REQUEST);
    assertEquals(1, codec.calls);
    assertTrue(model.histories.get(1).stream().anyMatch(m ->
        "tool".equals(m.role()) && m.content().contains("ONLY_ONE_SUBMISSION_TOOL_ALLOWED")));
  }

  @Test
  void stopsAtConfiguredBudgetAndRejectsReusedToolIds() {
    var model = new ScriptedModel(turn("c1", AgentLoop.TOOL, "bad"),
        turn("c2", AgentLoop.TOOL, "bad"));
    var error = assertThrows(ExtractionException.class,
        () -> loop(model, new StubCodec(), 2).extract(REQUEST));
    assertEquals(ExtractionException.Code.LOOP_LIMIT_REACHED, error.code());
    assertEquals(2, model.histories.size());

    var repeated = new ScriptedModel(turn("c1", AgentLoop.TOOL, "bad"),
        turn("c1", AgentLoop.TOOL, "valid"));
    assertEquals(ExtractionException.Code.INVALID_MODEL_RESPONSE,
        assertThrows(ExtractionException.class,
            () -> loop(repeated, new StubCodec(), 4).extract(REQUEST)).code());
  }

  @Test
  void invalidInputDoesNotCallProvider() {
    var model = new ScriptedModel();
    assertEquals(ExtractionException.Code.INVALID_INPUT,
        assertThrows(ExtractionException.class, () -> loop(model, new StubCodec(), 4)
            .extract(new ExtractionRequest("text", "+08:00", null))).code());
    assertTrue(model.histories.isEmpty());
  }

  private static final class ScriptedModel implements ModelClient {
    private final ArrayDeque<Turn> script = new ArrayDeque<>();
    private final List<List<Message>> histories = new ArrayList<>();

    ScriptedModel(Turn... turns) {
      script.addAll(List.of(turns));
    }

    @Override
    public Turn complete(List<Message> history, Duration remaining) {
      histories.add(List.copyOf(history));
      return script.removeFirst();
    }

    @Override
    public String model() {
      return "synthetic-test-model";
    }
  }

  private static final class StubCodec implements CandidateCodec {
    int calls;

    @Override
    public MedicationPlanCandidate decode(String arguments, ExtractionRequest request) {
      calls++;
      if ("bad".equals(arguments)) throw new InvalidArguments("medications");
      var medication = new MedicationPlanCandidate.Medication("合成药物A", null,
          new MedicationPlanCandidate.Dose(null, null), null, "每日三次", 3, List.of(),
          null, null, null, null, request.sourceText());
      return new MedicationPlanCandidate("1.0", request.timezone(), request.referenceDate(),
          List.of(medication), List.of());
    }

    @Override
    public String feedback(String code, List<CandidateValidation.Issue> issues) {
      return code;
    }
  }
}
