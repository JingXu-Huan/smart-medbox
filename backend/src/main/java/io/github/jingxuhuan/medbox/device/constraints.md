# device：开发约束

## 适用范围

适用于本模块及全部子包。继承 [后端全局约束](../../../../../../../../constraints.md)、[后端规约](../../../../../../../../AGENTS.md)；业务规则以 [本模块 requirements.md](requirements.md) 为依据，实施结构见 [design.md](design.md)。

## 模块边界

- 模块外只可使用 external 中的公开用例接口和显式 DTO。
- 允许业务依赖：`identity.external`；禁止读取对方 internal、实体或私有表。
- external 不暴露框架、仓储或内部可变对象；实现类默认包可见。
- domain 不依赖 Spring、HTTP、MQTT、JDBC 或其他业务模块，具体适配在 infra。

## 事务与关键行为

- 绑定、历史归属及凭据撤销同事务提交；操作日志在提交后输出；DeviceCommandQueue 必须加入发布方同一事务。Broker IO 在提交后执行；发布与更新 published_at 之间允许重试，靠稳定 ID 去重。
- 回调当前始终 deny；凭据与 ACL 完成前不能开放 allow。
- 虚拟设备目标通信为 WebSocket v1；旧 MQTT 回调保持默认拒绝，设备凭据与 WebSocket 授权未实现前不得放行。

## 变更与完成条件

- 先改需求/设计，再维护任务和验收；未决项的处理结果记录在 design.md。
- 数据库变化新增 Flyway 迁移，不改已应用的 V1；同步相关接口和调用方。
- 代码落地后才勾选实现任务；测试只有实际执行后才能记录为通过。

[开发任务](tasks.md) · [验收场景](acceptance.md)

## 绑定历史约束

- device_binding 与 device 当前指针的存在性、一致性及身份授权由应用事务维护，不使用外键或猜测旧数据。
- 不把浏览器本地状态或 BroadcastChannel 视为服务端业务数据来源；设备数据以 WebSocket v1 和后续协议澄清为准。


## 2026-12-03 管理端适配

管理端读写仍继承全部上级约束；不得将保存/入队标记为 APPLIED，不得将异常处置当作取药确认。
