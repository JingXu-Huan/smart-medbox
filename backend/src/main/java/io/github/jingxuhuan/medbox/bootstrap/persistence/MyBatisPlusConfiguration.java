package io.github.jingxuhuan.medbox.bootstrap.persistence;

import com.baomidou.mybatisplus.autoconfigure.ConfigurationCustomizer;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration
@Profile("!local")
class MyBatisPlusConfiguration {
  @Bean
  ConfigurationCustomizer postgresUuidTypeHandlerCustomizer() {
    return configuration ->
        configuration.getTypeHandlerRegistry().register(UUID.class, new PostgresUuidTypeHandler());
  }
}
