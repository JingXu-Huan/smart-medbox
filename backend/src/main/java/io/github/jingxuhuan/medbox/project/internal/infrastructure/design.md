# project.internal.infrastructure：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-project-internal-infrastructure) · [验收](../../acceptance.md#medbox-project-internal-infrastructure)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- 当前仅依赖 device.external.DeviceProtocolQuery；没有数据库端口。
- ProjectQuery 是对外用例接口，由 internal.application 实现。

- 没有专属表；固定阶段信息来自 ProjectQueryService。
- topics 来自设备公开协议查询，ProjectInfo 将列表复制为不可修改列表。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

没有业务事务、outbox 或数据库写入；不能为元数据读取引入医疗业务处理。

已有 HTTP 适配：[web](web/design.md)；没有数据库或外部客户端。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。
