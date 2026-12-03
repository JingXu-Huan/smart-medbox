# report：开发约束

## 适用范围

适用于本模块及全部子包。继承 [后端全局约束](../../../../../../../../constraints.md)、[后端规约](../../../../../../../../AGENTS.md)；业务规则以 [本模块 requirements.md](requirements.md) 为依据，实施结构见 [design.md](design.md)。

## 模块边界

- 模块外只可使用 external 中的公开用例接口和显式 DTO。
- 允许业务依赖：`identity.external`、`prescription.external`、`device.external`、`event.external`、`inventory.external`；禁止读取对方 internal、实体或私有表。
- external 不暴露框架、仓储或内部可变对象；实现类默认包可见。
- domain 不依赖 Spring、HTTP、MQTT、JDBC 或其他业务模块，具体适配在 infra。

## 事务与关键行为

- 只读聚合不得改变业务事实；跨模块多次读取的一致性、分页快照与导出过程的撤销处理需要明确，不把分散读取宣称为同一数据库快照。
- 未授权/已撤销、非法时间区间和不支持的筛选：拒绝，不返回空成功掩盖权限错误。
- 数量、时间、身份和来源按 requirements.md 的业务规则校验，不使用演示成功代替真实用例。

## 变更与完成条件

- 先改需求/设计，再维护任务和验收；未决项的处理结果记录在 design.md。
- 数据库变化新增 Flyway 迁移，不改已应用的 V1；同步相关接口和调用方。
- 代码落地后才勾选实现任务；测试只有实际执行后才能记录为通过。

[开发任务](tasks.md) · [验收场景](acceptance.md)


## 2026-12-03 管理端适配

管理端读写仍继承全部上级约束；不得将保存/入队标记为 APPLIED，不得将异常处置当作取药确认。
