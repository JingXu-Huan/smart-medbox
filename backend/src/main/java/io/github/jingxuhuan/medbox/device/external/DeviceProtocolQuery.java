package io.github.jingxuhuan.medbox.device.external;

import java.util.List;

/** Read-only device protocol metadata exposed to other modules. */
public interface DeviceProtocolQuery {
  List<String> topicTemplates();
}
