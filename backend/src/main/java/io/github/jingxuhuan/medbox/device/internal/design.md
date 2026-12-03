# device.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-device-internal) · [验收](../acceptance.md#medbox-device-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 设备绑定与通信 的实现，满足[模块规格](../requirements.md) DEV-R01 至 DEV-R04。其他模块不能依赖本包及子包。

已实现 DeviceProtocolQuery、六主题构造器和始终拒绝的 MQTT HTTP 回调；绑定、凭据、消息客户端与下发用例尚未实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infrastructure](infrastructure/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

现有协议元数据查询是纯技术适配，由 infrastructure.mqtt 实现 external.DeviceProtocolQuery；不为其增加无业务意义的应用服务或领域对象。

## 用例顺序与事务

1. 管理用例先以 identity.external 逐对象鉴权，再读取绑定与设备状态。
2. 换绑时原子更新纪元、历史归属与凭据撤销；命令入队时核对绑定、版本与有效期。
3. outbox 工作器在业务事务提交后发布，重试沿用 commandId 和内容。
4. 入站事件由 event 用例统一入账；device 通过公开契约接收经关联校验的应用/连接状态变化，避免 device 与 event 的应用层互相依赖。

绑定与撤销审计原子提交；DeviceCommandQueue 必须加入发布方同一事务。Broker IO 在提交后执行；发布与更新 published_at 之间允许重试，靠稳定 ID 去重。

失败约束：回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
