package io.github.jingxuhuan.medbox.shared;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfiguration {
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
                    .requestMatchers(HttpMethod.POST, "/api/v1/demo/plans")
                    .permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/v1/demo/records")
                    .permitAll()
                    .anyRequest()
                    .denyAll())
        .csrf(
            csrf ->
                csrf.ignoringRequestMatchers(
                    "/internal/mqtt/authn", "/internal/mqtt/authz", "/api/v1/demo/plans"))
        .build();
  }
}
