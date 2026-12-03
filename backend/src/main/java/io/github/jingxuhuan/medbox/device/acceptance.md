# 设备绑定与通信：验收规格

## DEV-AC10：绑定查询与旧确认恢复（目标，未执行）

- 无设备指针及活动绑定时返回无绑定；设备指针缺历史、活动绑定缺设备、患者或纪元不一致、多个设备指针均拒绝，不误报未绑定。
- V8 已确认或已领取且同操作者、同患者的幂等键，在 V9 无记录时查询与取消均返回原成功结果；其他患者不得读取该结果。V8 成功与 V9 取消/拒绝矛盾时拒绝并保留历史。
- 无授权的查询、结果恢复和取消均拒绝。V9 新请求的取消与确认仍须串行化，不得影响已提交结果；使用真实 PostgreSQL 验证并发与迁移，执行前不能标记通过。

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

[应用实现](internal/application/design.md) · [技术适配](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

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

[领域模型](internal/domain/design.md) · [端口实现](internal/infra/design.md) · [分层协作](internal/design.md)

## medbox.device.internal.domain

<a id="medbox-device-internal-domain"></a>

- 合法值正确；非法 ID 拒绝；公开模板始终恰好六个。
- 当前均返回 result=deny，不产生绑定或业务成功。
- 命令 ID 不变；新连接状态保留；旧凭据不能继续授权。

模型不暴露可变内部集合；无框架、网络或数据库环境时可判断规则。当前无已执行领域测试的证据。

[用例协调](internal/application/design.md) · [基础设施](internal/infra/design.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal.infra

<a id="medbox-device-internal-infra"></a>

- 回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
- 过期命令不发布；失败重试不能改变 ID、版本或内容。
- 旧版本、错误纪元、错误任务或未关联回执不得标为已应用；旧连接离线消息不覆盖新状态。

数据库约束、回滚、客户端失败与协议映射在准备推送/PR 时集中检查，完整迁移和集成交由 CI。SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

[事务协调](internal/application/design.md) · [领域端口](internal/domain/design.md) · [数据基线](../../../../../../../../../docs/data-model.md) · [总导航](../../../../../../../../README.md)

## medbox.device.internal.infra.mqtt

<a id="medbox-device-internal-infra-mqtt"></a>

- DEV-MQTT-AC01：合法 demo-box_01 构造 cmd/plan 正确，非法 ID 全部拒绝。
- DEV-MQTT-AC02：模板顺序和目录精确为上述六项，不存在第七主题。
- DEV-MQTT-AC03：未来投递重试不会重新分配业务 ID，PUBACK 不写为 APPLIED。

[主题测试](../../../../../../../test/java/io/github/jingxuhuan/medbox/device/internal/infra/mqtt/MqttTopicsTest.java)已有源码，ModuleWiringTest 间接覆盖模板；本轮未执行，客户端投递尚无验证。

[设备规格](requirements.md) · [对外契约](external/design.md) · [父包](internal/infra/design.md)

## medbox.device.internal.infra.web

<a id="medbox-device-internal-infra-web"></a>

- DEV-WEB-AC01：两个路径空 POST 或带任意凭据均不能得到 allow。
- DEV-WEB-AC02：未来撤销凭据、换绑、访问他人 topic 或使用通配符一律拒绝。
- DEV-WEB-AC03：Controller 不直接包含绑定查询 SQL 或业务规则，不记录秘密。

现有 [ModuleWiringTest](../../../../../../../test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java)覆盖两路径当前 deny；未来 ACL/撤销场景尚未实现，本轮未执行。

[设备规格](requirements.md) · [安全配置](../bootstrap/security/design.md) · [父包](internal/infra/design.md)

## 当前验证状态

SC-2、SC-3；已有主题单测和 ModuleWiringTest 的回调用例，本轮未执行。

本文件记录预期结果；没有实际命令或 CI 证据时，任何场景均不得记为通过。

## 追溯与执行

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

执行后记录：任务编号、规格/验收编号、环境、命令或 CI 链接、输入、预期、实际和时间。

## 双端与历史绑定验收目标（未执行）

- DEV-AC-BIND01：同一设备和同一用药人各最多一条未结束绑定；重复设备纪元被拒绝。
- DEV-AC-BIND02：换绑事务关闭原关系、更新设备当前归属和纪元，并撤销旧凭据；历史事件仍属于原患者；角色权限及当前对象授权缺一不可。
- DEV-AC-BIND03：迁移保留已有 device 行，不推造旧绑定人和绑定时间；旧数据经可信对账迁移前不获得新绑定用例的访问资格。
- DEV-AC-BIND04：独立设备端从服务端取得其业务数据；具体接口由后续设计提供。现有本地演示尚不满足该目标，未执行联调。

## WebSocket 发件箱迁移验收目标（未执行）

- DEV-AC-WS-OUT01：按顺序升级 V1–V6 后，可写入没有 MQTT topic 的 WebSocket 留言；`PLAN_COMMAND` / `REMIND_COMMAND` 无过期时间被拒绝；消息类型必须与信封 `type` 一致。
- DEV-AC-WS-OUT02：旧 topic、payload、ID、过期时间及发布状态原样保留，旧行不被误当成 WebSocket 消息；历史 MQTT 消息的处置不由迁移自动完成。
- DEV-AC-WS-OUT03：WebSocket 发送完成不能标记计划已应用；断线、重连和合法 PLAN_ACK 的完整投递、去重、对账语义随服务实现后验证。

V6 为迁移源码，迁移、回归测试和 WS 服务均未运行。

## 设备新协议验收目标（未执行）

- DEV-AC-WS08：验证、持久化和激活计划失败时不得返回 APPLIED；发送 APPLIED 之后掉线仍可原 ID 重传直至服务端 ACK，服务端接收前不得显示已应用。
- DEV-AC-WS09：设备 JWT 三天到期、在线续期；设备撤销或换绑后旧 JWT 拒绝，断线重放不绕过当前鉴权或历史归属。
- DEV-AC-WS10：所有业务上行等待 SERVER_ACK，心跳与 ACK 不产生 ACK 风暴；存储失败明确提示，禁止冒充安全入队。

## JWT、一次性票据与续期验收目标（未执行）

- DEV-AC-WS11：无效 Origin、无效或已用票据、签名/受众/设备/绑定不符均不得得到受保护数据；URL、日志、业务队列不含 JWT 和 ws-ticket。
- DEV-AC-WS12：设备端配对挑战 180 秒有效，管理端授权确认后凭独立 claimToken 领取；JWT 原到期前可通过 HTTPS 续期并保存新 token。回复丢失、存储失败及重试不得伪装续期成功。
- DEV-AC-WS13：JWT 超过 72 小时不可用于新连接或续期；撤销、换绑后旧令牌及活动连接立即失效；状态检查无法访问数据库时默认拒绝。
- DEV-AC-WS14：设备 JWT 不能调用用户管理 API；用户 Bearer 会话不能代替设备身份；旧 token 在原到期前可用于恢复，但撤销 sid 同时使其失效。


## 2026-12-03 管理端适配

DEV-M01-AC：解绑、换绑、禁用或绑定历史不一致时拒绝入队；outbox 失败回滚调用方事务；设置无设备应用回执时返回 SAVED_NOT_APPLIED。

验证状态：新增验收目标；未执行测试、迁移或联调。


## MyBatis-Plus 持久化约束（CONST-11）

持久化实现改为 MyBatis-Plus Mapper 后，现有数据库集成场景应覆盖行锁、幂等、事务回滚与对象授权；本轮未执行。
