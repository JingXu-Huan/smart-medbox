package io.github.jingxuhuan.medbox.bootstrap.security;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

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
  @Order(1)
  @Profile("!local")
  SecurityFilterChain accountAuthenticationSecurity(
      HttpSecurity http, AccountAuthentication authentication) throws Exception {
    return http.securityMatcher("/api/v1/auth/**", "/api/v1/device-bindings/**", "/api/v1/patients/**")
        .cors(Customizer.withDefaults())
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(cache -> cache.disable())
        .httpBasic(basic -> basic.disable())
        .formLogin(form -> form.disable())
        .logout(logout -> logout.disable())
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(
            auth ->
                auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/v1/auth/login/password").permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/v1/auth/me").authenticated()
                    .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout").authenticated()
                    .requestMatchers(HttpMethod.GET,
                        "/api/v1/patients/*/plans",
                        "/api/v1/patients/*/reminders",
                        "/api/v1/patients/*/attention",
                        "/api/v1/patients/*/today",
                        "/api/v1/patients/*/charts",
                        "/api/v1/patients/*/inventory")
                    .authenticated()
                    .requestMatchers(HttpMethod.POST,
                        "/api/v1/patients/*/plans",
                        "/api/v1/patients/*/plans/*/enabled",
                        "/api/v1/patients/*/schedule/publish",
                        "/api/v1/patients/*/reminders",
                        "/api/v1/patients/*/attention/*/actions")
                    .authenticated()
                    .requestMatchers(
                        HttpMethod.GET,
                        "/api/v1/device-bindings/current",
                        "/api/v1/device-bindings/confirmations/*")
                    .authenticated()
                    .requestMatchers(
                        HttpMethod.POST,
                        "/api/v1/device-bindings/preview",
                        "/api/v1/device-bindings/confirm",
                        "/api/v1/device-bindings/confirmations/*/cancel",
                        "/api/v1/device-bindings/*/unbind")
                    .authenticated()
                    .anyRequest()
                    .denyAll())
        .exceptionHandling(
            errors ->
                errors
                    .authenticationEntryPoint(
                        (request, response, failure) ->
                            AuthenticationErrorWriter.write(response, 401, "INVALID_SESSION"))
                    .accessDeniedHandler(
                        (request, response, failure) ->
                            AuthenticationErrorWriter.write(response, 403, "ACCESS_DENIED")))
        .addFilterBefore(
            new SessionAuthenticationFilter(authentication),
            UsernamePasswordAuthenticationFilter.class)
        .build();
  }

  @Bean
  @Order(2)
  @Profile("!local")
  SecurityFilterChain devicePairingAndWsSecurity(HttpSecurity http) throws Exception {
    return http.securityMatcher(
            "/api/v1/device-pairing/**",
            "/api/v1/device/ws-ticket",
            "/api/v1/device/token/refresh",
            "/ws/device/**")
        .cors(Customizer.withDefaults())
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(cache -> cache.disable())
        .httpBasic(basic -> basic.disable())
        .formLogin(form -> form.disable())
        .logout(logout -> logout.disable())
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(
            auth ->
                auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/v1/device-pairing/sessions").permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/v1/device-pairing/sessions/*/status")
                    .permitAll()
                    .requestMatchers(
                        HttpMethod.POST,
                        "/api/v1/device-pairing/sessions/*/cancel",
                        "/api/v1/device-pairing/sessions/*/claim",
                        "/api/v1/device/ws-ticket",
                        "/api/v1/device/token/refresh")
                    .permitAll()
                    .requestMatchers(HttpMethod.GET, "/ws/device/*").permitAll()
                    .anyRequest()
                    .denyAll())
        .build();
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource(
      @Value("${medbox.cors.allowed-origin-patterns:}") String allowedOriginPatterns) {
    List<String> patterns =
        Arrays.stream(allowedOriginPatterns.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .toList();
    var source = new UrlBasedCorsConfigurationSource();
    if (patterns.isEmpty()) {
      return source;
    }
    var config = new CorsConfiguration();
    config.setAllowedOriginPatterns(patterns);
    config.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
    config.setAllowedHeaders(
        List.of(
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Pairing-Claim",
            "Sec-WebSocket-Protocol"));
    config.setAllowCredentials(false);
    config.setMaxAge(3600L);
    source.registerCorsConfiguration("/api/v1/**", config);
    source.registerCorsConfiguration("/ws/device/**", config);
    return source;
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
