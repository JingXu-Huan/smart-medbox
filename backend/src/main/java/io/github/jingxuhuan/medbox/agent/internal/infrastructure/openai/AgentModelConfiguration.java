package io.github.jingxuhuan.medbox.agent.internal.infrastructure.openai;

import io.github.jingxuhuan.medbox.agent.internal.domain.LoopLimits;
import java.io.IOException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.json.JsonMapper;

@Configuration
@EnableConfigurationProperties(OpenAiProperties.class)
class AgentModelConfiguration {
  @Bean
  LoopLimits agentLoopLimits(OpenAiProperties properties) {
    return new LoopLimits(properties.maxTurns(), properties.maxSourceChars(),
        properties.maxToolCallsPerTurn(), properties.runTimeout());
  }

  @Bean(destroyMethod = "close")
  OpenAiCompatibleModelClient agentModelClient(OpenAiProperties properties, JsonMapper json)
      throws IOException {
    var resource = new ClassPathResource("agent/medication-plan-tool.json");
    var schema = json.readValue(resource.getContentAsString(StandardCharsets.UTF_8), Map.class);
    var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
        .followRedirects(HttpClient.Redirect.NEVER).build();
    return new OpenAiCompatibleModelClient(properties, json, http, schema);
  }
}
