package io.github.jingxuhuan.medbox.bootstrap.security;

import io.github.jingxuhuan.medbox.identity.external.AccountAuthentication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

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
  SecurityFilterChain accountAuthenticationSecurity(HttpSecurity http,
      AccountAuthentication authentication) throws Exception {
    return http.securityMatcher("/api/v1/auth/**")
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(cache -> cache.disable())
        .httpBasic(basic -> basic.disable())
        .formLogin(form -> form.disable())
        .logout(logout -> logout.disable())
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/login/password").permitAll()
            .requestMatchers(HttpMethod.GET, "/api/v1/auth/me").authenticated()
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout").authenticated()
            .anyRequest().denyAll())
        .exceptionHandling(errors -> errors
            .authenticationEntryPoint((request, response, failure) ->
                AuthenticationErrorWriter.write(response, 401, "INVALID_SESSION"))
            .accessDeniedHandler((request, response, failure) ->
                AuthenticationErrorWriter.write(response, 403, "ACCESS_DENIED")))
        .addFilterBefore(new SessionAuthenticationFilter(authentication),
            UsernamePasswordAuthenticationFilter.class)
        .build();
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
