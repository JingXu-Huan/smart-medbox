package io.github.jingxuhuan.medbox.project.internal.infrastructure.web;

import io.github.jingxuhuan.medbox.project.external.ProjectInfo;
import io.github.jingxuhuan.medbox.project.external.ProjectQuery;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ProjectController {
  private final ProjectQuery projectQuery;

  ProjectController(ProjectQuery projectQuery) {
    this.projectQuery = projectQuery;
  }

  @GetMapping("/api/v1/project")
  ProjectInfo project() {
    return projectQuery.getProject();
  }
}
