# 后端约束与边界

Java 21、Spring Boot、PostgreSQL。先完成模块化单体，内部模块通过应用服务与显式 DTO 交互，不直接访问彼此数据库实体。

开发入口见 [后端 SDD 导航](../backend/README.md)，共同原则见 [项目宪法](../constitution.md)。业务模块分别维护 `requirements.md`、`design.md`、`constraints.md`、`tasks.md`、`acceptance.md`；子包维护局部设计与约束，并链接到所属模块的需求、任务和验收。已有实现、待开发设计和实际验证结果分别记录。

## 按功能划分模块

根包为 `io.github.jingxuhuan.medbox`，先按业务功能划分模块，再区分模块对外契约与内部实现。

| 包 | 职责 |
| --- | --- |
| `identity` | 身份、当前监护授权、代办审计 |
| `prescription` | 处方来源、人工核对、计划审批、不可变计划版本 |
| `device` | 设备绑定、凭据、MQTT 协议、计划下发与设备应用状态 |
| `event` | 任务事件、幂等入站、对账、更正与结果投影 |
| `inventory` | 确认领用、补货、库存对账、阈值告警 |
| `report` | 共用授权查询、统计、CSV 导出、事件追溯 |
| `agent` | 候选字段抽取、白名单工具、外部模型编排 |
| `notification` | 通知投递、重试、投递记录 |
| `project` | 工程状态与协议元数据的只读展示，属于支撑模块 |
| `bootstrap` | 启动装配、全局安全等框架配置 |

各功能模块采用同一目录约定：

```text
<功能模块>/
├── external/                 对其他模块公开的用例接口、请求与结果 DTO
└── internal/                 模块内部实现
    ├── application/          用例编排、事务、权限校验
    ├── domain/               聚合、实体、值对象、领域规则、仓储端口
    └── infra/                持久化、消息、模型客户端等技术适配
        └── web/              Controller、HTTP 输入校验与协议映射
```

`external` 表示 Java 模块间可使用的契约，不表示匿名可访问的 HTTP API。HTTP 路径中的 `/internal/mqtt/*` 是 Broker 回调路径，与 Java 包的 external/internal 划分是两个层面。

按 SYS-R10 / ADR-012，每个模块的 `internal.infra` 独立封装本模块技术适配，与 application/domain 同级；端口仍由应用或领域定义。测试包与实现包一致，设计、约束、任务和验收链接随包迁移；全局安全装配继续放在 bootstrap.security。

## 依赖与封装

- 跨模块只依赖对方 `external` 中的用例接口和显式 DTO，通过依赖注入调用；不访问对方 `internal`、数据库实体或数据表。对外契约不引用内部类型及 Spring、JDBC 等框架类型。
- `application` 实现本模块对外用例，依赖领域和其他模块的对外契约。事务、逐次鉴权和业务用例协调在这里完成。
- `domain` 保存业务模型与不变量，不依赖 Spring、HTTP、MQTT、数据库实现、应用层或其他业务模块。仓储等端口由使用它们的领域层或应用层定义。
- `infra` 实现端口并提供技术适配；Controller 只映射协议和校验输入。当前 MQTT 回调仅提供拒绝响应，尚无凭据鉴权用例。纯技术协议元数据查询由该层实现对外查询契约，无须虚构领域对象。
- 实现类默认使用包可见性，确有跨内部子包使用需求时才公开。模块根包不堆放 Controller、Service 或实体；`bootstrap` 只做框架装配。
- 数据库不使用物理外键，模块通过 ID 逻辑关联。关联存在性、归属、状态、删除/归档和并发一致性由应用服务通过 external 契约维护，不能依赖数据库级联或跨模块查私有表。

当前项目查询的调用路径为：

```text
project.internal.infra.web.ProjectController
  → project.external.ProjectQuery
  → project.internal.application.ProjectQueryService
  → device.external.DeviceProtocolQuery
  → device.internal.infra.mqtt.MqttDeviceProtocolQuery
```

主题构造器 `MqttTopics` 封装在 `device.internal.infra.mqtt`，测试与其同包；项目查询只能获取设备模块公开的主题模板，不能依赖其内部枚举。全局安全配置位于 `bootstrap.security`。

## 当前能力与业务约束

当前提供只读 `/api/v1/project`、健康探针、MQTT 拒绝式认证骨架、主题构造器，以及仅 local/loopback 的文本候选提取 AgentLoop。处方模块已提供候选 DTO 与校验，但尚无持久化、人工审批或发布；现另有非 local 的用户名密码登录及可撤销会话源码，接口和边界见 backend/README.md / ADR-011；本轮未执行验证。其他业务仍为设计/职责占位。业务接口不返回伪造成功。

日志按 ADR-010 写入独立目录的 JSON 文件，控制台保留副本，运行、认证、操作审计与 Agent 执行日志均不进入业务数据库。业务记录自身保存操作者与来源；成功操作日志在事务提交后输出，日志故障不回滚业务。V4 安全移除历史空 audit_log；已有记录时停止迁移，先导出核验再明确清理，不自动删除历史日志。

计划从 DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED，设备 APPLIED 单独记录；这些为后续状态机设计。关键字段缺失阻止发布。计划、outbox 同事务写入；后台分发失败可重试，不将数据库提交等同设备已应用。

事件入站先校验认证身份、绑定纪元、schema 与任务关联，再以 inbox 唯一约束持久化。inbox、任务结果、库存领用及告警更新须在同一业务事务中避免重复扣减；事务完成后才进入业务回执阶段。此回执通道尚未定案。

疑似漏药判定要求任务窗口结束、设备正常、同步完整且无有效确认。待同步、设备故障单列。迟到事件或补记可重算，审计保留旧结果。报表、CSV、Agent 共用查询应用服务与相同授权过滤。

Agent 工具只能调用白名单的字段抽取、统计及事件查询。模型输出结构校验，查询条件由服务端限定，禁止任意 SQL。模型错误提供人工录入与直接查询路径。
