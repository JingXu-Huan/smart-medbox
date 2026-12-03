# 设备绑定与通信：验收规格

## 模块行为场景

| 编号 | 场景 | 给定 / 当 | 则 |
| --- | --- | --- | --- |
| DEV-AC01 | 主题边界 | 构造合法设备主题并尝试注入 /、+、#、空白和超长 ID | 合法值正确；非法 ID 拒绝；公开模板始终恰好六个。 |
| DEV-AC02 | 拒绝式回调 | POST /internal/mqtt/authn 与 /internal/mqtt/authz | 当前均返回 result=deny，不产生绑定或业务成功。 |
| DEV-AC03 | 重试与换绑 | 投递重试、接收旧连接离线事件并尝试使用撤销凭据 | 命令 ID 不变；新连接状态保留；旧凭据不能继续授权。 |

证据与测试状态：SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

## medbox.device.external

<a id="medbox-device-external"></a>

- 任何跨模块源码仅导入本 external 的公开类型。
- 非法/未授权输入有明确拒绝语义；重复调用的结果符合模块幂等约束。
- 对外结果可脱离数据库会话读取，不泄漏内部可变对象或密钥。
- topicTemplates() 返回既定顺序的六主题，不含内部 Kind 枚举。

[应用实现](internal/application/design.md) · [技术适配](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal

<a id="medbox-device-internal"></a>

- 模块 DEV-AC01 至 DEV-AC03 的业务结果可从公开接口观察。
- 回滚或重试不出现模块规格禁止的部分成功。
- 内部模型不从 external 返回；领域层不引用具体基础设施。

[模块根规格](requirements.md) · [对外契约](external/design.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal.application

<a id="medbox-device-internal-application"></a>

- DEV-AC01：合法值正确；非法 ID 拒绝；公开模板始终恰好六个。
- DEV-AC02：当前均返回 result=deny，不产生绑定或业务成功。
- DEV-AC03：命令 ID 不变；新连接状态保留；旧凭据不能继续授权。

SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

[领域模型](internal/domain/design.md) · [端口实现](internal/infrastructure/design.md) · [分层协作](internal/design.md)

## medbox.device.internal.domain

<a id="medbox-device-internal-domain"></a>

- 合法值正确；非法 ID 拒绝；公开模板始终恰好六个。
- 当前均返回 result=deny，不产生绑定或业务成功。
- 命令 ID 不变；新连接状态保留；旧凭据不能继续授权。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infrastructure/design.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal.infrastructure

<a id="medbox-device-internal-infrastructure"></a>

- 回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
- 过期命令不发布；失败重试不能改变 ID、版本或内容。
- 旧版本、错误纪元、错误任务或未关联回执不得标为已应用；旧连接离线消息不覆盖新状态。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal.infrastructure.mqtt

<a id="medbox-device-internal-infrastructure-mqtt"></a>

- DEV-MQTT-AC01：合法 demo-box_01 构造 cmd/plan 正确，非法 ID 全部拒绝。
- DEV-MQTT-AC02：模板顺序和目录精确为上述六项，不存在第七主题。
- DEV-MQTT-AC03：未来投递重试不会重新分配业务 ID，PUBACK 不写为 APPLIED。

[主题测试](../../../../../../../test/java/io/github/jingxuhuan/medbox/device/internal/infrastructure/mqtt/MqttTopicsTest.java)已有源码，ModuleWiringTest 间接覆盖模板；本轮未执行，客户端投递尚无验证。

[设备规格](requirements.md) · [对外契约](external/design.md) · [父包](internal/infrastructure/design.md)

## medbox.device.internal.infrastructure.web

<a id="medbox-device-internal-infrastructure-web"></a>

- DEV-WEB-AC01：两个路径空 POST 或带任意凭据均不能得到 allow。
- DEV-WEB-AC02：未来撤销凭据、换绑、访问他人 topic 或使用通配符一律拒绝。
- DEV-WEB-AC03：Controller 不直接包含绑定查询 SQL 或业务规则，不记录秘密。

现有 [ModuleWiringTest](../../../../../../../test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java)覆盖两路径当前 deny；未来 ACL/撤销场景尚未实现，本轮未执行。

[设备规格](requirements.md) · [安全配置](../bootstrap/security/design.md) · [父包](internal/infrastructure/design.md)

## 当前验证状态

SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。
