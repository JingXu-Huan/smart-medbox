package io.github.jingxuhuan.medbox.identity.internal.application;

import io.github.jingxuhuan.medbox.identity.external.AuthenticationException;
import io.github.jingxuhuan.medbox.identity.external.AuthenticationException.Code;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!local")
class LoginStrategyRegistry {
  private final Map<String, LoginStrategy> strategies;

  LoginStrategyRegistry(List<LoginStrategy> registered) {
    Map<String, LoginStrategy> methods = new HashMap<>();
    for (LoginStrategy strategy : registered) {
      if (strategy.method() == null || strategy.method().isBlank()
          || methods.putIfAbsent(strategy.method(), strategy) != null) {
        throw new IllegalStateException("Invalid or duplicate login strategy");
      }
    }
    strategies = Map.copyOf(methods);
  }

  LoginStrategy get(String method) {
    LoginStrategy strategy = method == null ? null : strategies.get(method);
    if (strategy == null) throw new AuthenticationException(Code.UNSUPPORTED_LOGIN_METHOD);
    return strategy;
  }
}
