# project：开发约束

## 适用范围

适用于本模块及全部子包。继承 [后端全局约束](../../../../../../../../constraints.md)、[后端规约](../../../../../../../../AGENTS.md)；业务规则以 [本模块 requirements.md](requirements.md) 为依据，实施结构见 [design.md](design.md)。

## 模块边界

- 模块外只可使用 external 中的公开用例接口和显式 DTO。
- 允许业务依赖：`device.external`；禁止读取对方 internal、实体或私有表。
- external 不暴露框架、仓储或内部可变对象；实现类默认包可见。
- domain 不依赖 Spring、HTTP、MQTT、JDBC 或其他业务模块，具体适配在 infrastructure。

## 事务与关键行为

- 没有业务事务、outbox 或数据库写入；不能为元数据读取引入医疗业务处理。
- DeviceProtocolQuery 装配失败应暴露为配置/启动问题，不返回伪造主题。
- 只返回真实工程说明，保持 businessReady=false；查询不得增加数据库、Broker 或模型副作用。

## 变更与完成条件

- 先改需求/设计，再维护任务和验收；未决项的处理结果记录在 design.md。
- 数据库变化新增 Flyway 迁移，不改已应用的 V1；同步相关接口和调用方。
- 代码落地后才勾选实现任务；测试只有实际执行后才能记录为通过。

[开发任务](tasks.md) · [验收场景](acceptance.md)
