package io.github.jingxuhuan.medbox.testsupport;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

@TestConfiguration(proxyBeanMethods = false)
@MapperScan(basePackageClasses = FixtureMapper.class)
public class FixtureDatabaseConfiguration {
  @Bean
  FixtureDatabase fixtureDatabase(FixtureMapper mapper) { return new FixtureDatabase(mapper); }
}
