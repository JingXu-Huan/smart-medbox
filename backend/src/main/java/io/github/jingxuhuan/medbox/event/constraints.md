# event：开发约束

## 适用范围

适用于本模块及全部子包。继承 [后端全局约束](../../../../../../../../constraints.md)、[后端规约](../../../../../../../../AGENTS.md)；业务规则以 [本模块 requirements.md](requirements.md) 为依据，实施结构见 [design.md](design.md)。

## 模块边界

- 模块外只可使用 external 中的公开用例接口和显式 DTO。
- 允许业务依赖：`identity.external`、`device.external`、`prescription.external`、`inventory.external`、`notification.external`；禁止读取对方 internal、实体或私有表。
- external 不暴露框架、仓储或内部可变对象；实现类默认包可见。
- domain 不依赖 Spring、HTTP、MQTT、JDBC 或其他业务模块，具体适配在 infra。

## 事务与关键行为

- 本模块是事件入账事务的协调入口；inventory 公开领用操作必须参与同一事务，失败时所有账务回滚。notification 仅登记待投递工作，实际发送在提交后。
- 同 ID 不同内容、身份/任务不匹配：拒绝并保留安全审计，不更新库存。
- 传输去重和任务业务去重分别落实；开盖不扣库存，合法迟到事实与修订可追溯。

## 变更与完成条件

- 先改需求/设计，再维护任务和验收；未决项的处理结果记录在 design.md。
- 数据库变化新增 Flyway 迁移，不改已应用的 V1；同步相关接口和调用方。
- 代码落地后才勾选实现任务；测试只有实际执行后才能记录为通过。

[开发任务](tasks.md) · [验收场景](acceptance.md)


## 2026-12-03 管理端适配

管理端读写仍继承全部上级约束；不得将保存/入队标记为 APPLIED，不得将异常处置当作取药确认。
