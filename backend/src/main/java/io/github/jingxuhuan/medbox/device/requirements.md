# 设备绑定与通信：需求规格

## 范围与当前状态

管理设备身份、当前/历史绑定、凭据和计划应用状态；虚拟设备通信采用 WebSocket，历史 MQTT 入口继续默认拒绝。

已有设备配对、绑定、凭据及 WebSocket 握手源码；计划下发、业务入账和可靠消息链路尚未完整实现或验证。历史 MQTT 回调默认拒绝。

已有依据：[DeviceProtocolQuery.java](external/DeviceProtocolQuery.java)、[MqttTopics.java](internal/infra/mqtt/MqttTopics.java)、[MqttAccessController.java](internal/infra/web/MqttAccessController.java)、[MqttTopicsTest.java](../../../../../../../test/java/io/github/jingxuhuan/medbox/device/internal/infra/mqtt/MqttTopicsTest.java)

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

## medbox.device.internal.infra.mqtt 的局部需求

- DEV-MQTT-R01：只构造六个冻结主题，完整消息格式以[协议 v0.1](../../../../../../../../../docs/protocol/mqtt-v0.1.md)为准。
- DEV-MQTT-R02：deviceId 严格匹配 [A-Za-z0-9_-]{1,64}，拒绝路径、通配符、空白和超长值。
- DEV-MQTT-R03：公开模板查询返回不可修改的列表；不向调用方暴露内部 Kind 枚举。
- DEV-MQTT-R04：QoS 1 与 PUBACK 均不表示业务恰好一次、数据库入账或设备已应用。

## medbox.device.internal.infra.web 的局部需求

- DEV-WEB-R01：POST /internal/mqtt/authn 和 POST /internal/mqtt/authz 均只返回 {"result":"deny"}。
- DEV-WEB-R02：当前不解析凭据、不读取绑定、不发放会话、不返回伪造 allow。
- DEV-WEB-R03：未来 Controller 只映射 EMQX 输入输出，身份与绑定规则在应用用例。
- DEV-WEB-R04：鉴权请求中的密码、令牌和客户端字段不能原样记录到日志。

## 关联设计与验收

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

需求定义可观察结果；实现接口、模型和事务由 design.md 维护。需求变化时同步 tasks.md 和 acceptance.md。

## 设备归属与双端边界（DEV-R05、DEV-R06）

- DEV-R05：当前设备归属和历史绑定独立表达；新绑定、换绑、解绑需校验操作权限及当前用药人授权，换绑保留历史并递增 bindingEpoch，旧凭据撤销。无可信历史的旧记录不得在迁移中虚构操作者或时间。
- DEV-R06：虚拟设备和管理端为独立入口；虚拟设备业务数据由服务端提供。设备数据清单、设备数据接口及其认证细节由另一项设计决定，不在此处预设字段或接口。旧本地演示不能作为该需求已实现的证据。

追溯 SYS-R11/12、CONST-04/05/08/10。

## WebSocket 发件箱（DEV-R07）

新设备出站消息统一采用 WebSocket v1，使用设备 ID、消息类型和信封，不需要 MQTT topic。计划与提醒命令须有过期时间，其他协议允许无过期时间的消息不强加该字段。历史 MQTT 消息保留原数据，不自动解释为 WebSocket 消息；发送尝试不等于设备已应用。追溯 SYS-R13、CONST-05/06/08。

## 管理端绑定查询和历史确认恢复（DEV-R10）

当前绑定查询必须先检查 `device.read` 和当前用药人授权；设备当前指针与活动绑定历史缺失、不一致或存在多个指针时拒绝，不能返回未绑定。V9 上线前的 V8 已确认配对应可通过原操作者、幂等键和目标用药人恢复成功结果；不能对已成功的旧请求返回取消成功。恢复时不得泄露其他患者信息，禁止伪造操作者、归属或绑定历史。适用 CONST-01/04/06/10。

## 设备确认、凭据与补传（DEV-R08）

设备接受计划并持久化/切换后才返回 APPLIED，服务端成功处理 APPLIED 后方可标为设备已应用。设备业务上行均须稳定 UUID、可靠持久化及重传，直到服务端业务 ACK；心跳与 ACK 不互相确认。设备 JWT 三天有效，在线定时续期，撤销/换绑须立即阻断；握手采用一次性 ws-ticket，断线补传的原连接/接收连接和序号范围以协议为准。计划与任务使用 UUID；当前六种药品可固定作虚拟演示，业务计划仍来自后端。

## 设备 JWT 与票据握手（DEV-R09）

设备独立 JWT 按受信 HS256 密钥签名、72 小时到期；设备使用 JWT 换取 30 秒一次性 ws-ticket 并通过 WebSocket 子协议完成握手，验证设备授权会话和绑定后才能交换业务数据。设备在到期前通过 HTTPS 续期并持久化新 JWT；撤销/换绑使会话失效并关闭旧连接；过期不能续期，需经授权用户重新配对。具体见设备鉴权设计；已有源码，尚未完成联调验证。关联 CONST-04/05/07/08/10。

## 2026-12-03 管理端适配

DEV-M01（CONST-03/04/05/06/09/10）：公开绑定锁定及计划命令事务入队契约；通过当前 device 指针和 device_binding 双重校验，拒绝失效纪元。提醒设置保存在独立业务配置表，乐观版本控制；保存不等于已应用。


## MyBatis-Plus 持久化约束（CONST-11）

数据库访问遵守 CONST-11；保持现有业务行为、鉴权和事务边界。
