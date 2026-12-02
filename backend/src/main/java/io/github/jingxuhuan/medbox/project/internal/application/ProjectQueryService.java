package io.github.jingxuhuan.medbox.project.internal.application;

import io.github.jingxuhuan.medbox.device.external.DeviceProtocolQuery;
import io.github.jingxuhuan.medbox.project.external.ProjectInfo;
import io.github.jingxuhuan.medbox.project.external.ProjectQuery;
import org.springframework.stereotype.Service;

@Service
class ProjectQueryService implements ProjectQuery {
  private final DeviceProtocolQuery deviceProtocolQuery;

  ProjectQueryService(DeviceProtocolQuery deviceProtocolQuery) {
    this.deviceProtocolQuery = deviceProtocolQuery;
  }

  @Override
  public ProjectInfo getProject() {
    return new ProjectInfo(
        "smart-medbox",
        "scaffold",
        false,
        "PostgreSQL",
        "MQTT 5.0",
        deviceProtocolQuery.topicTemplates());
  }
}
