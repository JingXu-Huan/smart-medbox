# project.external：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-project-external) · [验收](../acceptance.md#medbox-project-external)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

目标：向模块外提供 工程状态与协议元数据 的稳定用例接口与显式 DTO。行为依据见[模块规格](../requirements.md)中的 PRJ-R01 至 PRJ-R04。

## 契约设计

| 状态 | 契约 | 约束 |
| --- | --- | --- |
| 已实现 | ProjectQuery.getProject() | 无参数，返回 ProjectInfo。 |
| 已实现 | ProjectInfo | record：name:String、stage:String、businessReady:boolean、database:String、protocol:String、topics:List<String>；构造时 List.copyOf。 |
| 已实现 | GET /api/v1/project | 匿名只读 HTTP 接口，返回上述 JSON 字段；Controller 只调用 ProjectQuery。 |

公开 DTO 使用标量、明确单位/时间及值的快照；不返回 internal 类型、数据库实体、Spring 请求对象、JDBC 或模型 SDK 类型。actor 身份只能由可信认证上下文传入，不能由用户或模型自报为可信。

调用方：本模块 HTTP/其他适配入口。

ProjectInfo 的 topics 使用 List.copyOf，避免调用方修改返回集合；HTTP JSON 的既定字段保持兼容。
