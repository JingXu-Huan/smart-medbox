# report.internal：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../requirements.md) · [模块设计](../design.md) · [模块约束](../constraints.md) · [任务](../tasks.md#medbox-report-internal) · [验收](../acceptance.md#medbox-report-internal)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 目标与范围

封装 统一授权查询与报表 的实现，满足[模块规格](../requirements.md) RPT-R01 至 RPT-R04。其他模块不能依赖本包及子包。

新增管理端今日与 7/30 日计划任务查询源码；确认链路未接入，完成率等指标明确未知，CSV 和真实依从性统计仍待实现。

## 分层设计

| 子包 | 负责 | 依赖限制 |
| --- | --- | --- |
| [application](application/design.md) | 用例编排、权限、事务 | 本模块 external/domain、其他模块 external；不依赖具体适配器 |
| [domain](domain/design.md) | 模型、不变量与仓储等端口 | JDK 与本模块领域类型；不依赖框架或其他业务模块 |
| [infra](infra/design.md) | 持久化、IO 与协议适配 | 实现本模块端口；入口调用用例接口，不承载业务规则 |

当前分层仅为职责占位；以下顺序用于后续开发，不表示已有服务或表。

## 用例顺序与事务

1. 将 HTTP 或工具输入转换为同一个查询 DTO，验证时间范围、分页和允许的过滤字段。
2. 经 identity.external 校验当前对象权限，再调用 prescription/device/event/inventory 的公开查询接口。
3. 按任务键合并最新有效结果与同步状态，应用统一时区和分类口径。
4. 返回统一结果给页面/CSV/Agent；长时间导出在读取或交付阶段重新核验权限，具体一致性策略实施前确定。

只读聚合不得改变业务事实；跨模块多次读取的一致性、分页快照与导出过程的撤销处理需要明确，不把分散读取宣称为同一数据库快照。

失败约束：未授权/已撤销、非法时间区间和不支持的筛选：拒绝，不返回空成功掩盖权限错误。
