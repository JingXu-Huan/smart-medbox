# project.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-project-internal) · [验收](../acceptance.md#medbox-project-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 工程状态与协议元数据 的实现，满足[模块规格](../requirements.md) PRJ-R01 至 PRJ-R04。其他模块不能依赖本包及子包。

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infrastructure](infrastructure/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

现有 ProjectQueryService 实现 ProjectQuery，ProjectController 仅依赖公开用例；domain 暂无业务模型。

## 用例顺序与事务

1. 安全过滤器允许 GET /api/v1/project。
2. ProjectController 将 HTTP 请求映射到 ProjectQuery.getProject()。
3. ProjectQueryService 通过 DeviceProtocolQuery 读取六个主题模板并构造 ProjectInfo。
4. Controller 返回 DTO 供 JSON 序列化，不执行任何业务写入。

没有业务事务、outbox 或数据库写入；不能为元数据读取引入医疗业务处理。

失败约束：DeviceProtocolQuery 装配失败应暴露为配置/启动问题，不返回伪造主题。
