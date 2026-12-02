# 工程状态与协议元数据：技术设计

## 阅读入口与实现状态

[需求](requirements.md) · [模块设计](design.md) · [约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

已实现 ProjectQuery、ProjectInfo、ProjectQueryService 与 GET /api/v1/project；属于只读骨架说明。

待实现接口和模型是建议设计，落代码前细化方法签名与失败语义。

## 设计与依赖

[对外契约](external/design.md) · [内部协作](internal/design.md) · [应用层](internal/application/design.md) · [领域层](internal/domain/design.md) · [基础设施](internal/infrastructure/design.md)

允许依赖：[device.external](../device/external/design.md)

使用方：当前无其他业务模块使用；由本模块入口提供能力。。所有跨模块调用经对方 external，不暴露实体、仓储或框架类型。

1. 安全过滤器允许 GET /api/v1/project。
2. ProjectController 将 HTTP 请求映射到 ProjectQuery.getProject()。
3. ProjectQueryService 通过 DeviceProtocolQuery 读取六个主题模板并构造 ProjectInfo。
4. Controller 返回 DTO 供 JSON 序列化，不执行任何业务写入。

事务边界：没有业务事务、outbox 或数据库写入；不能为元数据读取引入医疗业务处理。

## 对外契约

| 状态 | 接口或能力 | 输入输出与语义 |
| --- | --- | --- |
| 已实现 | ProjectQuery.getProject() | 无参数，返回 ProjectInfo。 |
| 已实现 | ProjectInfo | record：name:String、stage:String、businessReady:boolean、database:String、protocol:String、topics:List<String>；构造时 List.copyOf。 |
| 已实现 | GET /api/v1/project | 匿名只读 HTTP 接口，返回上述 JSON 字段；Controller 只调用 ProjectQuery。 |

## 数据与异常

- 没有专属表；固定阶段信息来自 ProjectQueryService。
- topics 来自设备公开协议查询，ProjectInfo 将列表复制为不可修改列表。

- DeviceProtocolQuery 装配失败应暴露为配置/启动问题，不返回伪造主题。
- 不得通过对外字段泄漏密钥、异常堆栈或未实现能力。

## 待决事项

- 后续工程阶段及 businessReady 的真实门槛；未满足前保留 false。

## 追溯与维护

[后端 SDD 导航与工作流](../../../../../../../../README.md) · [后端边界](../../../../../../../../../docs/backend.md) · [数据模型](../../../../../../../../../docs/data-model.md) · [六主题协议](../../../../../../../../../docs/protocol/mqtt-v0.1.md) · [验收基线](../../../../../../../../../docs/acceptance.md)

变更行为时先更新对应规格编号、契约和验收场景，再修改实现；新增表使用后续 Flyway 迁移。测试结果只在实际执行后记录。
