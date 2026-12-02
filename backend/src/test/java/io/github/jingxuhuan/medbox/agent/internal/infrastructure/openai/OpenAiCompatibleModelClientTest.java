package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import io.github.jingxuhuan.medbox.agent.external.ExtractionException;
import io.github.jingxuhuan.medbox.agent.internal.application.ModelClient;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class OpenAiCompatibleModelClientTest {
  private final JsonMapper json = JsonMapper.builder().build();
  private HttpServer server;

  @BeforeEach
  void start() throws Exception {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.start();
  }

  @AfterEach
  void stop() {
    server.stop(0);
  }

  private OpenAiCompatibleModelClient client(int maxBytes, Duration timeout) {
    var config = new OpenAiProperties(true,
        URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v1/"),
        "synthetic-key", "synthetic-model", 4, 16000, 4, maxBytes, 2048,
        timeout, Duration.ofSeconds(60));
    return new OpenAiCompatibleModelClient(config, json, HttpClient.newHttpClient(),
        Map.of("type", "function", "function", Map.of("name", "submit_medication_plan")));
  }

  @Test
  void sendsCompatibleMessagesAndParsesToolCalls() throws Exception {
    var sent = new AtomicReference<Map<?, ?>>();
    var authorization = new AtomicReference<String>();
    server.createContext("/v1/chat/completions", exchange -> {
      authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
      sent.set(json.readValue(exchange.getRequestBody().readAllBytes(), Map.class));
      byte[] body = json.writeValueAsString(Map.of("choices", List.of(Map.of(
          "finish_reason", "tool_calls", "message", Map.of("role", "assistant",
              "tool_calls", List.of(Map.of("id", "c2", "type", "function",
                  "function", Map.of("name", "submit_medication_plan", "arguments", "{}"))))))))
          .getBytes(StandardCharsets.UTF_8);
      exchange.sendResponseHeaders(200, body.length);
      exchange.getResponseBody().write(body);
      exchange.close();
    });
    var assistant = new ModelClient.Turn(null,
        List.of(new ModelClient.ToolCall("c1", "submit_medication_plan", "{}")), "synthetic reasoning");
    try (var client = client(4096, Duration.ofSeconds(5))) {
      var result = client.complete(List.of(ModelClient.Message.text("user", "synthetic input"),
          ModelClient.Message.assistant(assistant), ModelClient.Message.tool("c1", "{}")),
          Duration.ofSeconds(5));
      assertEquals("submit_medication_plan", result.toolCalls().getFirst().name());
    }
    assertEquals("Bearer synthetic-key", authorization.get());
    assertEquals("synthetic-model", sent.get().get("model"));
    assertEquals(false, sent.get().get("stream"));
    var messages = (List<?>) sent.get().get("messages");
    assertEquals("c1", ((Map<?, ?>) messages.get(2)).get("tool_call_id"));
    assertEquals("synthetic reasoning", ((Map<?, ?>) messages.get(1)).get("reasoning_content"));
    assertEquals(2048, sent.get().get("max_tokens"));
  }

  @Test
  void providerErrorsNeverExposeBodyOrCredentials() {
    server.createContext("/v1/chat/completions", exchange -> {
      byte[] body = "sensitive provider body".getBytes(StandardCharsets.UTF_8);
      exchange.sendResponseHeaders(429, body.length);
      exchange.getResponseBody().write(body);
      exchange.close();
    });
    try (var client = client(4096, Duration.ofSeconds(5))) {
      var error = assertThrows(ExtractionException.class,
          () -> client.complete(List.of(), Duration.ofSeconds(5)));
      assertEquals(ExtractionException.Code.PROVIDER_UNAVAILABLE, error.code());
      assertFalse(error.getMessage().contains("sensitive"));
      assertFalse(error.getMessage().contains("synthetic-key"));
    }
  }

  @Test
  void capsBodyBytesDuringDownload() {
    server.createContext("/v1/chat/completions", exchange -> {
      byte[] body = "x".repeat(512).getBytes(StandardCharsets.UTF_8);
      exchange.sendResponseHeaders(200, body.length);
      exchange.getResponseBody().write(body);
      exchange.close();
    });
    try (var client = client(128, Duration.ofSeconds(5))) {
      assertEquals(ExtractionException.Code.INVALID_MODEL_RESPONSE,
          assertThrows(ExtractionException.class,
              () -> client.complete(List.of(), Duration.ofSeconds(5))).code());
    }
  }

  @Test
  void timesOutEvenWhenHeadersArriveBeforeTheBody() {
    var release = new CountDownLatch(1);
    server.createContext("/v1/chat/completions", exchange -> {
      exchange.sendResponseHeaders(200, 0);
      exchange.getResponseBody().flush();
      try {
        release.await(5, TimeUnit.SECONDS);
      } catch (InterruptedException interrupted) {
        Thread.currentThread().interrupt();
      } finally {
        exchange.close();
      }
    });
    var client = client(4096, Duration.ofMillis(100));
    try {
      assertEquals(ExtractionException.Code.MODEL_TIMEOUT,
          assertThrows(ExtractionException.class,
              () -> client.complete(List.of(), Duration.ofSeconds(1))).code());
    } finally {
      release.countDown();
      client.close();
    }
  }
}
