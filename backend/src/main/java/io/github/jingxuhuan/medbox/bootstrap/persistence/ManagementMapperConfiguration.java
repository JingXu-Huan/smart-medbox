package io.github.jingxuhuan.medbox.bootstrap.persistence;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration
@Profile("!local")
@MapperScan({"io.github.jingxuhuan.medbox.prescription.internal.infra.persistence", "io.github.jingxuhuan.medbox.event.internal.infra.persistence"})
class ManagementMapperConfiguration {}
