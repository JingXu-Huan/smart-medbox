# prescription.internal.infrastructure：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-prescription-internal-infrastructure) · [验收](../../acceptance.md#medbox-prescription-internal-infrastructure)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

已定义 MedicationPlanCandidate 和 CandidatePlanValidator，并实现候选语义校验；V1 已有 plan_version，处方、计划任务、核对持久化和发布用例尚未实现。

本层实现持久化、协议和外部服务适配，业务依据见[模块 SDD](../../design.md)。

## 端口实现与数据归属

- PlanVersionRepository：保存新版本及读取历史快照。
- PrescriptionRepository：保存来源引用与核对记录。
- 版本分配/并发控制端口：按设备与纪元防止并发版本冲突。

- 现有 plan_version：唯一键 device_id + binding_epoch + version，含 status、timezone、snapshot、effective_at、valid_until。
- 后续 prescription、plan_task 及核对记录由本模块拥有，字段与索引需新增 Flyway 迁移。
- message_outbox 由 device 管理，处方模块通过 external 入队；不直接操作该表。

全库迁移放在 [resources/db/migration](../../../../../../../../resources/db/migration)，只能新增后续迁移；不得为适配器方便而直接查询其他模块私有表。

## 事务与 IO

发布的新版本、任务定义、审计和设备 outbox 入队加入同一事务；禁止 REQUIRES_NEW 把入队独立提交，禁止在事务内等待 Broker 回执。

未来 HTTP 入口归 internal.infrastructure.web；仅映射协议、校验输入和调用用例。其他适配子包按真实实现需要创建并补充 SDD。

HTTP 错误使用稳定错误码和 traceId，不输出堆栈；当前统一错误处理尚未实现。日志不含完整处方、令牌、密钥或真实患者内容。
