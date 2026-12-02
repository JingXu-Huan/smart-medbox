package io.github.jingxuhuan.medbox.project.external;

import java.util.List;

public record ProjectInfo(
    String name,
    String stage,
    boolean businessReady,
    String database,
    String protocol,
    List<String> topics) {
  public ProjectInfo {
    topics = List.copyOf(topics);
  }
}
