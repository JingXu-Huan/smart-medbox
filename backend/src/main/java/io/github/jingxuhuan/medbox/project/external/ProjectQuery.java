package io.github.jingxuhuan.medbox.project.external;

/** Read-only project status exposed to adapters and other modules. */
public interface ProjectQuery {
  ProjectInfo getProject();
}
