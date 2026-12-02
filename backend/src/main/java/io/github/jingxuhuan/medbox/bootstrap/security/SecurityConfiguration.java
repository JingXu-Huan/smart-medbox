package io.github.jingxuhuan.medbox.bootstrap.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfiguration {
  @Bean
  @Order(0)
  @Profile("local")
  SecurityFilterChain localExtractionSecurity(HttpSecurity http) throws Exception {
    String path = "/api/v1/agent/medication-plans/extract";
    return http.securityMatcher(path)
        .authorizeHttpRequests(auth -> auth.requestMatchers(HttpMethod.POST, path)
            .access((authentication, context) -> new AuthorizationDecision(
                isLoopback(context.getRequest().getRemoteAddr())))
            .anyRequest().denyAll())
        .csrf(csrf -> csrf.ignoringRequestMatchers(path))
        .build();
  }

  private static boolean isLoopback(String address) {
    return "127.0.0.1".equals(address) || "::1".equals(address)
        || "0:0:0:0:0:0:0:1".equals(address);
  }

  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(
            auth ->
                auth.requestMatchers(
                        HttpMethod.GET,
                        "/actuator/health",
                        "/actuator/health/**",
                        "/api/v1/project")
                    .permitAll()
                    .requestMatchers(
                        HttpMethod.POST, "/internal/mqtt/authn", "/internal/mqtt/authz")
                    .permitAll()
                    .anyRequest()
                    .denyAll())
        .csrf(csrf -> csrf.ignoringRequestMatchers("/internal/mqtt/authn", "/internal/mqtt/authz"))
        .build();
  }
}
