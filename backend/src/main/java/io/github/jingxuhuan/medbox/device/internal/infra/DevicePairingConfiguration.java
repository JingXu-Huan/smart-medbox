package io.github.jingxuhuan.medbox.device.internal.infra;

import io.github.jingxuhuan.medbox.device.internal.application.DeviceJwtService;
import io.github.jingxuhuan.medbox.device.internal.application.DeviceRateLimiter;
import io.github.jingxuhuan.medbox.device.internal.application.DeviceTokenCodec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Deque;
import java.util.HexFormat;
import java.util.concurrent.ConcurrentHashMap;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

@Configuration
@Profile("!local")
@MapperScan("io.github.jingxuhuan.medbox.device.internal.infra.persistence")
@EnableConfigurationProperties(DeviceJwtProperties.class)
class DevicePairingConfiguration {
  private static final SecureRandom RANDOM = new SecureRandom();
  private static final String SHORT_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

  @Bean
  TransactionTemplate devicePairingTransactions(PlatformTransactionManager manager) {
    var template = new TransactionTemplate(manager);
    template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
    template.setTimeout(15);
    return template;
  }

  @Bean
  DeviceJwtService deviceJwtService(DeviceJwtProperties properties, ObjectMapper objectMapper) {
    return new Hs256DeviceJwtService(properties, objectMapper);
  }

  @Bean
  DeviceTokenCodec deviceTokenCodec() {
    return new DeviceTokenCodec() {
      @Override
      public String randomUrlSafeToken(int byteLength) {
        byte[] bytes = new byte[byteLength];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
      }

      @Override
      public String randomFingerprint() {
        byte[] bytes = new byte[4];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().withUpperCase().formatHex(bytes);
      }

      @Override
      public String randomShortCode(String fingerprint) {
        StringBuilder suffix = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
          suffix.append(SHORT_CODE_ALPHABET.charAt(RANDOM.nextInt(SHORT_CODE_ALPHABET.length())));
        }
        return "MB6-" + fingerprint.substring(0, 4) + "-" + suffix;
      }

      @Override
      public String randomVirtualDeviceId() {
        byte[] bytes = new byte[4];
        RANDOM.nextBytes(bytes);
        return "vbox-" + HexFormat.of().formatHex(bytes);
      }

      @Override
      public String sha256Hex(String raw) {
        try {
          return HexFormat.of()
              .formatHex(
                  MessageDigest.getInstance("SHA-256")
                      .digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException unavailable) {
          throw new IllegalStateException("SHA-256 unavailable");
        }
      }
    };
  }

  @Bean
  DeviceRateLimiter deviceRateLimiter() {
    var buckets = new ConcurrentHashMap<String, Deque<Instant>>();
    return (bucketKey, maxRequests, windowSeconds, now) -> {
      if (buckets.size() > 10_000) {
        buckets.clear();
      }
      Deque<Instant> window = buckets.computeIfAbsent(bucketKey, k -> new ArrayDeque<>());
      Instant cutoff = now.minusSeconds(windowSeconds);
      synchronized (window) {
        while (!window.isEmpty() && !window.peekFirst().isAfter(cutoff)) {
          window.pollFirst();
        }
        if (window.size() >= maxRequests) {
          return false;
        }
        window.addLast(now);
        return true;
      }
    };
  }
}
