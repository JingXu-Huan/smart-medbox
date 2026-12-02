package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import io.github.jingxuhuan.medbox.agent.external.ExtractionException;
import io.github.jingxuhuan.medbox.agent.external.ExtractionException.Code;
import io.github.jingxuhuan.medbox.agent.internal.application.ModelClient;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

final class OpenAiCompatibleModelClient implements ModelClient, AutoCloseable {
  private final OpenAiProperties config;
  private final JsonMapper json;
  private final HttpClient http;
  private final Map<?, ?> tool;

  OpenAiCompatibleModelClient(OpenAiProperties config, JsonMapper json,
      HttpClient http, Map<?, ?> tool) {
    this.config = config;
    this.json = json.rebuild().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    this.http = http;
    this.tool = tool;
    if (config.callTimeout() == null || config.callTimeout().isNegative()
        || config.callTimeout().isZero() || config.callTimeout().compareTo(Duration.ofMinutes(1)) > 0
        || config.maxResponseBytes() < 128 || config.maxResponseBytes() > 4 * 1024 * 1024
        || config.maxOutputTokens() < 1 || config.maxOutputTokens() > 16384) {
      throw new IllegalArgumentException("Invalid model IO limits");
    }
  }

  @Override
  public String model() {
    return config.model();
  }

  @Override
  public Turn complete(List<Message> history, Duration remaining) {
    if (!config.enabled()) throw new ExtractionException(Code.AGENT_DISABLED);
    URI endpoint = endpoint();
    Duration timeout = remaining.compareTo(config.callTimeout()) < 0
        ? remaining : config.callTimeout();
    if (timeout.isNegative() || timeout.isZero()) throw new ExtractionException(Code.MODEL_TIMEOUT);
    var payload = Map.of(
        "model", config.model(),
        "messages", history.stream().map(this::message).toList(),
        "tools", List.of(tool),
        "tool_choice", "auto",
        "max_tokens", config.maxOutputTokens(),
        "stream", false);
    var request = HttpRequest.newBuilder(endpoint).timeout(timeout)
        .header("Authorization", "Bearer " + config.apiKey())
        .header("Content-Type", "application/json")
        .header("Accept", "application/json")
        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload),
            StandardCharsets.UTF_8)).build();
    var pending = http.sendAsync(request, info -> new BoundedBody(config.maxResponseBytes()));
    final HttpResponse<byte[]> response;
    try {
      response = pending.get(Math.max(1, timeout.toMillis()), TimeUnit.MILLISECONDS);
    } catch (TimeoutException timeoutError) {
      pending.cancel(true);
      throw new ExtractionException(Code.MODEL_TIMEOUT);
    } catch (InterruptedException interrupted) {
      pending.cancel(true);
      Thread.currentThread().interrupt();
      throw new ExtractionException(Code.PROVIDER_UNAVAILABLE);
    } catch (ExecutionException failed) {
      Throwable cause = failed.getCause();
      while (cause != null) {
        if (cause instanceof BodyLimitExceeded) {
          throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
        }
        if (cause instanceof java.net.http.HttpTimeoutException) {
          throw new ExtractionException(Code.MODEL_TIMEOUT);
        }
        cause = cause.getCause();
      }
      throw new ExtractionException(Code.PROVIDER_UNAVAILABLE);
    }
    if (response.statusCode() == 429 || response.statusCode() >= 500) {
      throw new ExtractionException(Code.PROVIDER_UNAVAILABLE);
    }
    if (response.statusCode() < 200 || response.statusCode() >= 300) {
      throw new ExtractionException(Code.PROVIDER_REJECTED);
    }
    try {
      return parse(json.readValue(response.body(), Map.class));
    } catch (ExtractionException known) {
      throw known;
    } catch (RuntimeException invalid) {
      throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    }
  }

  private URI endpoint() {
    var base = config.baseUrl();
    if (base == null || config.model() == null || config.model().isBlank()
        || config.apiKey() == null || config.apiKey().isBlank()
        || config.apiKey().chars().anyMatch(c -> c < 33 || c > 126)
        || base.getHost() == null || base.getUserInfo() != null
        || base.getQuery() != null || base.getFragment() != null
        || !("https".equalsIgnoreCase(base.getScheme())
            || ("http".equalsIgnoreCase(base.getScheme())
                && Set.of("localhost", "127.0.0.1", "::1", "[::1]").contains(base.getHost())))) {
      throw new ExtractionException(Code.MODEL_NOT_CONFIGURED);
    }
    String url = base.toString().replaceAll("/+$", "");
    return URI.create(url + "/chat/completions");
  }

  private Map<String, Object> message(Message message) {
    var result = new LinkedHashMap<String, Object>();
    result.put("role", message.role());
    result.put("content", message.content());
    if (message.toolCallId() != null) result.put("tool_call_id", message.toolCallId());
    if (message.reasoningContent() != null) {
      result.put("reasoning_content", message.reasoningContent());
    }
    if (!message.toolCalls().isEmpty()) {
      result.put("tool_calls", message.toolCalls().stream().map(call -> Map.of(
          "id", call.id(), "type", "function",
          "function", Map.of("name", call.name(), "arguments", call.arguments()))).toList());
    }
    return result;
  }

  private Turn parse(Map<?, ?> root) {
    if (!(root.get("choices") instanceof List<?> choices) || choices.size() != 1
        || !(choices.getFirst() instanceof Map<?, ?> choice)
        || !(choice.get("message") instanceof Map<?, ?> message)
        || !"assistant".equals(message.get("role"))) {
      throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    }
    if ("content_filter".equals(choice.get("finish_reason"))
        || (message.get("refusal") instanceof String refusal && !refusal.isBlank())) {
      throw new ExtractionException(Code.MODEL_REFUSED);
    }
    if ("length".equals(choice.get("finish_reason"))) {
      throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    }
    var calls = new ArrayList<ToolCall>();
    Object rawCalls = message.get("tool_calls");
    if (rawCalls != null) {
      if (!(rawCalls instanceof List<?> list) || list.size() > config.maxToolCallsPerTurn()) {
        throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
      }
      for (Object raw : list) {
        if (!(raw instanceof Map<?, ?> call) || !"function".equals(call.get("type"))
            || !(call.get("function") instanceof Map<?, ?> function)) {
          throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
        }
        String id = required(call.get("id"));
        String name = required(function.get("name"));
        if (!id.matches("[A-Za-z0-9_-]{1,128}") || !name.matches("[A-Za-z0-9_-]{1,64}")) {
          throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
        }
        calls.add(new ToolCall(id, name, required(function.get("arguments"))));
      }
    }
    String content = optional(message.get("content"));
    if (calls.isEmpty() && (content == null || content.isBlank())) {
      throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    }
    return new Turn(content, calls, optional(message.get("reasoning_content")));
  }

  private String required(Object value) {
    if (!(value instanceof String text) || text.isBlank()) {
      throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    }
    return text;
  }

  private String optional(Object value) {
    if (value == null) return null;
    if (!(value instanceof String text)) throw new ExtractionException(Code.INVALID_MODEL_RESPONSE);
    return text;
  }

  @Override
  public void close() {
    http.close();
  }

  private static final class BodyLimitExceeded extends IOException {}

  /** Cancellation and byte accounting happen while receiving, before allocating an unbounded body. */
  private static final class BoundedBody implements HttpResponse.BodySubscriber<byte[]> {
    private final int maxBytes;
    private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    private final CompletableFuture<byte[]> body = new CompletableFuture<>();
    private Flow.Subscription subscription;

    BoundedBody(int maxBytes) {
      this.maxBytes = maxBytes;
    }

    @Override
    public CompletionStage<byte[]> getBody() {
      return body;
    }

    @Override
    public void onSubscribe(Flow.Subscription subscription) {
      this.subscription = subscription;
      subscription.request(Long.MAX_VALUE);
    }

    @Override
    public void onNext(List<ByteBuffer> buffers) {
      if (body.isDone()) return;
      for (ByteBuffer buffer : buffers) {
        if (buffer.remaining() > maxBytes - bytes.size()) {
          subscription.cancel();
          body.completeExceptionally(new BodyLimitExceeded());
          return;
        }
        byte[] chunk = new byte[buffer.remaining()];
        buffer.get(chunk);
        bytes.writeBytes(chunk);
      }
    }

    @Override
    public void onError(Throwable error) {
      body.completeExceptionally(error);
    }

    @Override
    public void onComplete() {
      body.complete(bytes.toByteArray());
    }
  }
}
