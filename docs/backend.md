# 后端约束与边界

Java 21、Spring Boot、PostgreSQL。先完成模块化单体，内部模块通过应用服务与显式 DTO 交互，不直接访问彼此数据库实体。

预留 identity、prescription、device、event、inventory、report、agent、notification 模块。当前只提供只读 `/api/v1/project`、健康探针、MQTT 拒绝式认证骨架和主题构造器。业务接口不返回伪造成功。

计划从 DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED，设备 APPLIED 单独记录；这些为后续状态机设计。关键字段缺失阻止发布。计划、outbox 同事务写入；后台分发失败可重试，不将数据库提交等同设备已应用。

事件入站先校验认证身份、绑定纪元、schema 与任务关联，再以 inbox 唯一约束持久化。inbox、任务结果、库存领用及告警更新须在同一业务事务中避免重复扣减；事务完成后才进入业务回执阶段。此回执通道尚未定案。

疑似漏药判定要求任务窗口结束、设备正常、同步完整且无有效确认。待同步、设备故障单列。迟到事件或补记可重算，审计保留旧结果。报表、CSV、Agent 共用查询应用服务与相同授权过滤。

Agent 工具只能调用白名单的字段抽取、统计及事件查询。模型输出结构校验，查询条件由服务端限定，禁止任意 SQL。模型错误提供人工录入与直接查询路径。

`demo` profile 提供本机合成计划和取药查询，详见 [SDD](specs/demo-intake/spec.md)。固定演示身份的 Bearer 凭据与设备 MQTT 凭据分离。默认模式不启用，不能用于真实处方或患者账号。
