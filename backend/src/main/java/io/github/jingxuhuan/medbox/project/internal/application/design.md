# project.internal.application：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-project-internal-application) · [验收](../../acceptance.md#medbox-project-internal-application)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

本层落实 工程状态与协议元数据 的权限、用例顺序与事务。规格编号及业务验收见[模块 SDD](../../design.md)。

## 输入输出与调用顺序

公开入口使用[external 契约](../../external/design.md)；不把 Controller、数据库记录或 SDK 对象作为用例参数。

1. 安全过滤器允许 GET /api/v1/project。
2. ProjectController 将 HTTP 请求映射到 ProjectQuery.getProject()。
3. ProjectQueryService 通过 DeviceProtocolQuery 读取六个主题模板并构造 ProjectInfo。
4. Controller 返回 DTO 供 JSON 序列化，不执行任何业务写入。

现有实现：ProjectQueryService 构造注入 DeviceProtocolQuery，getProject() 构造 ProjectInfo；无权限对象、写库或网络 IO。

## 事务、幂等和失败

没有业务事务、outbox 或数据库写入；不能为元数据读取引入医疗业务处理。

- DeviceProtocolQuery 装配失败应暴露为配置/启动问题，不返回伪造主题。
- 不得通过对外字段泄漏密钥、异常堆栈或未实现能力。

允许的跨模块依赖：`device.external`。同一数据库中的协作用例也不能直接读取对方实体或表。
