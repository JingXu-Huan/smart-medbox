# 设备绑定与通信：需求规格

## 范围与当前状态

管理设备身份、当前/历史绑定、凭据和计划应用状态，封装 MQTT 协议与可靠命令投递。

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

已有依据：[DeviceProtocolQuery.java](external/DeviceProtocolQuery.java)、[MqttTopics.java](internal/infrastructure/mqtt/MqttTopics.java)、[MqttAccessController.java](internal/infrastructure/web/MqttAccessController.java)、[MqttTopicsTest.java](../../../../../../../test/java/io/github/jingxuhuan/medbox/device/internal/infrastructure/mqtt/MqttTopicsTest.java)

本文件的“已实现”以当前源码为准；未实现契约的名称和模型是开发建议，实施时先细化输入、输出和错误语义，不视为已存在的 Java API。

## 行为规格

| 编号 | 规则 | 行为约束 |
| --- | --- | --- |
| DEV-R01 | 设备身份 | deviceId 仅允许 [A-Za-z0-9_-]{1,64}；认证身份、topic 与 payload 必须一致，虚拟端与实体端不能同时共用身份。 |
| DEV-R02 | 绑定纪元 | 换绑递增 bindingEpoch 并撤销旧凭据；历史事件保留原归属，不能转记给新用药人。 |
| DEV-R03 | 命令与应用 | 仅在绑定、计划版本、有效时间和任务标识有效时下发；PUBACK 只代表 Broker 接收，APPLIED 只由合法计划应用回执确认。 |
| DEV-R04 | 在线与权限 | 仅有协议规定的六主题；设备 ACL 限自身主题，retained 在线快照不证明持续可达，旧 connectionId 不覆盖新连接。 |

## medbox.device.internal.domain 的局部需求

- DEV-R01：deviceId 仅允许 [A-Za-z0-9_-]{1,64}；认证身份、topic 与 payload 必须一致，虚拟端与实体端不能同时共用身份。
- DEV-R02：换绑递增 bindingEpoch 并撤销旧凭据；历史事件保留原归属，不能转记给新用药人。
- DEV-R03：仅在绑定、计划版本、有效时间和任务标识有效时下发；PUBACK 只代表 Broker 接收，APPLIED 只由合法计划应用回执确认。
- DEV-R04：仅有协议规定的六主题；设备 ACL 限自身主题，retained 在线快照不证明持续可达，旧 connectionId 不覆盖新连接。

## medbox.device.internal.infrastructure.mqtt 的局部需求

- DEV-MQTT-R01：只构造六个冻结主题，完整消息格式以[协议 v0.1](../../../../../../../../../docs/protocol/mqtt-v0.1.md)为准。
- DEV-MQTT-R02：deviceId 严格匹配 [A-Za-z0-9_-]{1,64}，拒绝路径、通配符、空白和超长值。
- DEV-MQTT-R03：公开模板查询返回不可修改的列表；不向调用方暴露内部 Kind 枚举。
- DEV-MQTT-R04：QoS 1 与 PUBACK 均不表示业务恰好一次、数据库入账或设备已应用。

## medbox.device.internal.infrastructure.web 的局部需求

- DEV-WEB-R01：POST /internal/mqtt/authn 和 POST /internal/mqtt/authz 均只返回 {"result":"deny"}。
- DEV-WEB-R02：当前不解析凭据、不读取绑定、不发放会话、不返回伪造 allow。
- DEV-WEB-R03：未来 Controller 只映射 EMQX 输入输出，身份与绑定规则在应用用例。
- DEV-WEB-R04：鉴权请求中的密码、令牌和客户端字段不能原样记录到日志。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。
