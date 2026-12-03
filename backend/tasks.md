# 后端开发任务

## 模块内基础设施包调整（2026-12-03）

- [x] SYS-T10：按 SYS-R10 / ADR-012 将 9 个功能模块的技术适配统一迁移到 internal.infra，同步主源码、同包测试、规约、设计、链接和任务/验收锚点；关联 INFRA-AC01 至 INFRA-AC03。
  - 范围：agent、device、event、identity、inventory、notification、prescription、project、report；保留各模块 application/domain/external 与 bootstrap.security 的职责。
  - 验证：只核对目录、Java package/import、引用及迁移前后源文件内容；按 AGENTS.md，格式化、构建和测试留到推送/PR 阶段，本轮不执行。
  - 完成依据：9 个主源码目录与 agent/device/identity 的 3 个同包测试目录已迁移；27 个 Java 文件的包名引用及 97 份既有 Markdown 文档引用已同步，并补充 SYS-R10 / ADR-012。
  - 2026-12-03 结构核对：108 个 Java 文件均与迁移前内容逐字节比较，除预期包名替换外无变化、无新增/丢失；包声明与目录一致，旧包目录/引用及受影响链接/锚点错误均为 0。构建、格式化和测试未执行。

## 任务执行规则

先读 requirements.md、constraints.md 与 design.md，再执行可独立验收的任务。全局条目管理模块依赖，具体实现子任务以各模块 tasks.md 为准。只有实际落地后勾选任务，测试执行状态单独记录。

## 跨模块推进顺序

- [ ] SYS-T01：确定可信登录身份、监护同意与设备凭据方案。
  - 规格：SYS-R01；负责：identity、device、bootstrap.security；验收：对应模块 acceptance.md。
- [ ] SYS-T02：完成手工核对、不可变计划与事务 outbox 发布。
  - 规格：SYS-R02、SYS-R03；负责：prescription、device；验收：对应模块 acceptance.md。
- [ ] SYS-T03：完成事件关联、双重幂等与库存/告警原子入账。
  - 规格：SYS-R03、SYS-R04；负责：event、inventory；验收：对应模块 acceptance.md。
- [ ] SYS-T04：决策业务入账确认通道后再接入补传删除闭环。
  - 规格：SYS-R03；负责：event、device；验收：对应模块 acceptance.md。
- [ ] SYS-T05：统一报表、CSV、Agent 查询与授权撤销语义。
  - 规格：SYS-R01、SYS-R05；负责：report、agent；验收：对应模块 acceptance.md。
- [ ] SYS-T06：接入受限模型与提交后通知，验证外部失败回退。
  - 规格：SYS-R01、SYS-R06；负责：agent、notification；验收：对应模块 acceptance.md。
- [x] SYS-T07：新增 V2 移除 V1 的 9 个物理外键，并补充 schema 无外键的数据库验收测试源码。
  - 规格：SYS-R07 / CONST-10；负责：数据库迁移、DatabaseSmokeTest；验收：DB-AC01、DB-AC02。迁移与测试源码已修改，本轮未执行。
- [ ] SYS-T08：随关联写入/删除业务实现，通过模块 external 补齐存在性、归属、状态和并发一致性处理。
  - 规格：SYS-R07 / CONST-10；负责：各业务模块应用服务；验收：对应模块关联写入、删除和历史保留场景。
- [x] SYS-T09：补齐账号/登录数据结构与其余业务实体建模基线。
  - 规格：SYS-R08、IDN-R05 至 IDN-R08；负责：identity、数据库迁移；验收：DB-AC03/04、IDN-AC04/05。
  - 完成依据：V3__identity_login_foundation.sql、docs/data-model.md、ADR-009、DatabaseSmokeTest 测试源码；本轮未执行迁移和测试，不表示登录业务已完成。
- [x] SYS-T10：移除数据库日志设计与历史空日志表，配置独立日志目录内的 JSON 文件。
  - 规格：SYS-R09 / ADR-010 / CONST-04、CONST-06、CONST-07；负责：数据库迁移、bootstrap 配置、各模块规格；验收：DB-AC05、LOG-AC01 至 LOG-AC03。
  - 完成依据：V4__remove_database_audit_log.sql、application.yml、DatabaseSmokeTest 测试源码、相关事务设计；本轮未执行迁移、启动或测试。业务操作日志随用例接入，目录/轮转按 SYS-T11 配置，外部采集平台待接入。
- [x] SYS-T11：按用户要求将日志保存到独立目录，补齐轮转、目录忽略和容器持久化/权限。
  - 规格：SYS-R09 / ADR-010 / CONST-06；负责：application.yml、Dockerfile、compose.yaml、.gitignore、部署文档；验收：LOG-AC01、LOG-AC04。
  - 完成依据：本地 logs/backend、MEDBOX_LOG_DIR、容器 /app/logs 与 backend-logs 卷配置；本轮未启动应用、执行轮转、构建镜像或运行测试。

## medbox

<a id="medbox"></a>

- [ ] 新业务放入相应模块并补齐模块/目标子包规格。
- [ ] 新模块先确定数据归属、依赖方向与事务协调入口，再接入组件扫描。
- [ ] 增加需要数据库的用例时明确 local 的行为，不能无数据库时返回伪造业务成功。
- [ ] 推送前按规约执行必要装配测试，完整启动/迁移由 CI 验证。

## medbox.bootstrap

<a id="medbox-bootstrap"></a>

- [ ] 引入业务认证前明确 session/token 及可信身份传播方案。
- [ ] 按用例开放最小路径并保持对象权限在应用服务逐次校验。
- [ ] 需要错误/traceId 等通用装配时先补子包 SDD，再实施。
- [ ] 调整安全配置时同步检查现有匿名只读接口与拒绝式回调。

## medbox.bootstrap.security

<a id="medbox-bootstrap-security"></a>

- [ ] 定案业务登录、Broker 回调来源保护与设备凭据方案。
- [ ] 增加认证主体到可信 actor 上下文的映射，应用层逐对象授权。
- [ ] 任何白名单/CSRF 变更同时更新本矩阵及必要安全场景。
- [ ] 保持拒绝式回调，完成绑定/凭据与 ACL 后才实现允许路径。

## 任务验收入口

[需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)

DatabaseSmokeTest 检查必要基础版本 V1 至 V4 的成功记录，不约束迁移总数；包含旧资料升级、账号约束、空日志表移除与非空记录保护的测试源码。当前数据库迁移与测试均未执行。

## 本轮认证接入（2026-12-02）

- [x] 按 ADR-011 / IDN-T08 新增 PASSWORD 策略、注册表、独立认证事务、JDBC/HTTP 和 bootstrap.security Bearer 链源码；关联 SEC-R05 / SEC-AC05，详细实现路径见 identity/tasks.md。
- [ ] 推送/PR 前对涉及的源文件集中格式化并执行必要轻量检查/测试；本轮未执行，完整验证交远端 CI。账号密码/事务、过滤器、PostgreSQL/HTTP 集成及 local 隔离测试源码已补，不标记为通过。
