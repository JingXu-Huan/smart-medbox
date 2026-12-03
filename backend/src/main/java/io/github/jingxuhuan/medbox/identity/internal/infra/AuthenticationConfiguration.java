package io.github.jingxuhuan.medbox.identity.internal.infra;

import io.github.jingxuhuan.medbox.identity.internal.application.PasswordVerifier;
import io.github.jingxuhuan.medbox.identity.internal.application.SessionTokens;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration
@Profile("!local")
@MapperScan("io.github.jingxuhuan.medbox.identity.internal.infra.persistence")
class AuthenticationConfiguration {
  @Bean
  Clock authenticationClock() {
    return Clock.systemUTC();
  }

  @Bean
  TransactionTemplate authenticationTransactions(PlatformTransactionManager manager) {
    var transactions = new TransactionTemplate(manager);
    // Authentication state must commit even if a caller later rolls back its own business work.
    transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    transactions.setTimeout(10);
    return transactions;
  }

  @Bean
  PasswordEncoder accountPasswordEncoder() {
    return new DelegatingPasswordEncoder("bcrypt", Map.of("bcrypt", new BCryptPasswordEncoder(12)));
  }

  @Bean
  PasswordVerifier passwordVerifier(PasswordEncoder accountPasswordEncoder) {
    String dummy = accountPasswordEncoder.encode(randomToken());
    return (password, encoded) -> {
      boolean supported = encoded != null
          && encoded.matches("\\{bcrypt\\}\\$2[aby]\\$\\d{2}\\$[./A-Za-z0-9]{53}");
      try {
        boolean matches = accountPasswordEncoder.matches(password, supported ? encoded : dummy);
        return supported && matches;
      } catch (IllegalArgumentException invalidEncoding) {
        return false;
      }
    };
  }

  @Bean
  SessionTokens sessionTokens() {
    return new SessionTokens() {
      @Override
      public String issue() {
        return randomToken();
      }

      @Override
      public String digest(String token) {
        try {
          return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
              .digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException unavailable) {
          throw new IllegalStateException("SHA-256 unavailable");
        }
      }
    };
  }

  private static final SecureRandom RANDOM = new SecureRandom();

  private static String randomToken() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
