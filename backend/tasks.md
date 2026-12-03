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

## 两端与权限任务

- [x] SYS-T11：编写独立前端、服务端数据来源、RBAC 与设备归属设计，并新增 V5 结构源码；关联 SYS-R11/12，验收 SYS-AC11–14。迁移未执行。
- [ ] SYS-T12：identity 实现角色分配/撤销、权限查询与逐对象授权，防止提权及自授；关联 IDN-R14/15。
- [ ] SYS-T13：device 实现可信旧绑定对账、绑定/换绑及凭据撤销的事务与并发控制；关联 DEV-R05。
- [ ] SYS-T14：依据 WebSocket 协议实现服务端计划和业务数据接入，替换旧跨标签页直连与非授权的本地模拟业务状态；六种模拟药品目录按用户决定可暂时固定。关联 DEV-R06。

## WebSocket v1 数据模型评估

- [x] WS-DB-T01：核对 V1–V5 与 WebSocket v1，形成数据映射、兼容迁移方向及待澄清问题，见 `docs/websocket-database-assessment.md`；关联 SYS-R13 / SYS-AC15–18。
- [ ] WS-DB-T02：协议负责人明确 ID/版本作用域、事件重放顺序、权威药品目录、各消息回执策略及设备鉴权，评估库存与留言边界。
- [ ] WS-DB-T03：在相关规格和兼容方案明确后，追加后续 Flyway 迁移并实现可靠收发和业务入账；不得把评估当成已完成迁移。

## 用户确认的批次与可靠性任务

- [x] SYS-T15：记录逐药自报、同次批次 double-check、单粒校准及差异由用户决定，更新协议/需求/验收；关联 SYS-R14、SYS-AC19/20。仅规格，未实现。
- [ ] SYS-T16：为计划/任务/批次建立 UUID 标识与批次核对、校准、差异及语音留言持久化方案并实现；不改历史迁移，关联 SYS-AC19/20/23/24。
- [ ] SYS-T17：落地全部设备业务上行 IndexedDB 队列、可靠补传与服务端事务后 ACK，修复设备 APPLIED 的持久化顺序并实现服务端投递状态；关联 SYS-AC21/22。
- [ ] SYS-T18：实现设备专用 3 天 JWT 的 WSS 首帧认证、提前续期、撤销与换绑失效；落实已确认的断线重放连接与序号范围。关联 SYS-AC23。

## 管理端登录上下文任务（IDN-R16/17）

- [ ] SYS-T19：实现登录及 `/me` 上下文、管理端登录/选人门禁和受保护业务路由的逐次授权；按 identity IDN-T09–T11 与 IDN-AC14–19 追溯，现阶段仅有设计，未实现或验证。


## 2026-12-03 管理端适配

- [x] SEC-M01-T：SessionAuthenticationFilter 与 SecurityConfiguration 覆盖患者 GET/POST 明确路由；补患者路由身份清理测试源码。
- [x] API-M01-T：bootstrap.web 统一新管理接口错误映射，设备提醒 Controller 使用局部 advice，均不查询业务表。

未执行格式化、编译、测试或迁移，完整验证交给 CI。


## 持久化测试访问（CONST-11）

- [x] 将数据库集成测试的数据准备与断言改为测试专用 MyBatis-Plus Mapper；保留迁移和数据库约束验收，验证状态另行记录。
