# 后端验收与验证记录

## 判定与证据

### 基础设施包组织（SYS-R10 / ADR-012）

- INFRA-AC01：9 个功能模块的技术适配位于各自 `internal.infra`；生产与测试目录和 Java package 一致，类名、可见性及包内访问关系保持一致。
- INFRA-AC02：Java 包/导入、模块文档链接、任务与验收锚点、全局规约同步到新路径；不保留旧包的重复实现。
- INFRA-AC03：用例端口仍归 application/domain，跨模块仍只使用 external；全局安全链留在 bootstrap.security。接口、事务、安全规则和数据库迁移保持原行为。

以上为迁移验收目标，实际执行证据另记；包路径核对不等同构建、测试或联调通过。

2026-12-03 实际记录：9 个主源码目录、3 个同包测试目录已迁移。一次结构核对确认 108 个 Java 文件在预期包名替换后与迁移前内容一致，无新增/丢失或其他内容变化；包声明与目录不一致、旧包引用/目录、受影响文档链接与锚点错误均为 0。此证据只覆盖结构和内容保持，不代表编译、运行装配或业务验收通过；本轮未执行格式化、构建、测试、迁移或联调，后续按规约在推送/PR 阶段集中验证。

模块规格使用 `模块前缀-R01` 编号，验收使用 `模块前缀-AC01`；场景写清给定、当、则。验收总基线见 [验收计划](../docs/acceptance.md)，其中样本数和时间指标均为待验证目标。

| 已有测试源码 | 覆盖 | 当前文档状态 |
| --- | --- | --- |
| [ModuleWiringTest](src/test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java) | 项目 JSON/六主题与 MQTT 两个 deny 回调 | 已有源码，本轮未执行 |
| [MqttTopicsTest](src/test/java/io/github/jingxuhuan/medbox/device/internal/infra/mqtt/MqttTopicsTest.java) | 主题注入拒绝和设备命名空间 | 已有源码，本轮未执行 |
| [DatabaseSmokeTest](src/test/java/io/github/jingxuhuan/medbox/DatabaseSmokeTest.java) | 有 DB_PASSWORD 时启动 Flyway，检查 V1 至 V4、无物理外键、账号兼容性、日志空表移除与非空保护 | 已有源码，本轮未执行；不固定迁移总数 |

## 数据关联验收

- DB-AC01：新库顺序应用 V1 至 V4，或已有库追加后续迁移后，基础版本成功记录均存在；V1 至 V3 校验和不变。
- DB-AC02：迁移后的当前业务 schema 在 pg_constraint 中没有 contype='f' 的约束；ID 列、本表主键、唯一性、非空与 CHECK 继续生效。
- DB-AC03：已有 V2 用户升级 V3 后保留 ID、名称和创建时间；账号状态为 ACTIVE、auth_version 为 1、updated_at 回填原 created_at，不生成任何登录标识、密码或会话。
- DB-AC04：同种规范化登录标识不能被两个账号占用；每个账号每种标识最多一条；密码字段拒绝未带算法标识的明文和 noop 编码；会话摘要唯一且有效期必须晚于创建时间；归档时间与归档状态配套。
- DB-AC05：V4 移除空 audit_log，最终业务 schema 不含该表；若历史表存在记录则迁移明确失败、保留原表/记录，部署者须先导出核验再明确清理并重试。迁移不自动丢弃历史记录，其他业务表保留。
- 应用层关联校验随未来业务用例实现后分别验收；不能把无外键迁移通过等同应用关联完整性已实现。

## 日志边界验收

- LOG-AC01：从 backend 目录启动后，日志写入项目 logs/backend/smart-medbox.log，设置 MEDBOX_LOG_DIR 后写入指定目录；文件为逐行 JSON，控制台保留副本，无数据库 appender、日志实体或日志仓储。容器非 root 用户可写入 /app/logs，Compose 日志卷在重建容器后保留；当前仅配置已修改，本轮未启动验证。
- LOG-AC04：按 UTC 日期或单文件达到 10MB 轮转到同一日志目录的 archive 子目录，归档 gzip 压缩，保留 14 天、归档总量上限 512MB，启动时检查清理；日志目录及压缩归档不进入 Git。本轮未运行轮转/容器验证。
- LOG-AC02：未来业务用例成功提交后输出成功操作日志；回滚/拒绝只输出相应结果，不声称成功。业务记录保留真实操作者、用药人和来源；日志输出失败不回滚业务、不回写数据库。相应用例尚未实现。
- LOG-AC03：输出仅允许必要事件名、结果、错误码、traceId 和获准的内部 ID，不记录密码、令牌、凭据摘要、处方全文或模型正文；日志不是历史业务事实的唯一保存位置。字段过滤与采集保留策略待实际接入后验收。

实际验证后在相关任务/PR 中记录规格编号、输入、预期、实际、环境、运行命令/CI 链接和时间；不为每个空包机械增加测试。

## medbox

<a id="medbox"></a>

- BOOT-AC01：local 配置可装配项目查询与拒绝式回调，不依赖本地数据库。
- BOOT-AC02：默认持久化环境由 Flyway 管理迁移，不在启动类手工建表。
- BOOT-AC03：项目查询只说明 scaffold/businessReady=false，不宣称业务闭环完成。

对应测试源码为 ModuleWiringTest 与 DatabaseSmokeTest，本轮未执行。部署与 CI 的实际可用性以运行证据为准。

## medbox.bootstrap

<a id="medbox-bootstrap"></a>

- CFG-AC01：只有既定 GET/POST 路径可穿过过滤器；其他路径拒绝。
- CFG-AC02：HTTP 回调可调用时仍返回 deny，不能据 permitAll 宣称设备已获授权。
- CFG-AC03：框架配置中无业务写库、真实处方或硬编码秘密。

已有 HTTP 装配测试见 [ModuleWiringTest](src/test/java/io/github/jingxuhuan/medbox/ModuleWiringTest.java)，未覆盖全部安全拒绝矩阵，本轮未运行。

[根包规格](src/main/java/io/github/jingxuhuan/medbox/design.md) · [总导航](README.md)

## medbox.bootstrap.security

- SEC-AC05：非 local 仅 POST /api/v1/auth/login/password 匿名可用，GET /api/v1/auth/me、POST /api/v1/auth/logout 必须有效 Bearer；cookie/query/HttpSession 不授予身份，未知路径拒绝。local 不装配数据库认证；错误无秘密并含 traceId。预期对应 IDN-AC08 至 IDN-AC13，实际执行另记。

<a id="medbox-bootstrap-security"></a>

- SEC-AC01：匿名 GET 项目说明可读取，内容无健康记录或凭据。
- SEC-AC02：两个 Broker POST 返回 deny；不能因过滤器 permitAll 得到业务 allow。
- SEC-AC03：未开放路径和错误方法不会进入受保护用例；CSRF 忽略范围不扩散。

现有 ModuleWiringTest 覆盖前两类路径，拒绝矩阵尚需随认证实现补充。当前未执行测试。

[实现](src/main/java/io/github/jingxuhuan/medbox/bootstrap/security/SecurityConfiguration.java) · [MQTT 回调](src/main/java/io/github/jingxuhuan/medbox/device/internal/infra/web/design.md) · [身份授权规格](src/main/java/io/github/jingxuhuan/medbox/identity/requirements.md) · [总导航](README.md)

## 文档链验收

- DOC-AC01：每个业务模块的 requirements/design/constraints/tasks/acceptance 各有明确职责与有效入口。
- DOC-AC02：每个有效子包有 design.md、constraints.md，可追溯到所属模块需求、任务与验收。
- DOC-AC03：任务有规格编号、责任包和完成依据，未执行的验证保持未执行。

## 后续记录格式

实际执行后记录：规格/验收编号、任务、命令或 CI 链接、环境、输入、预期、实际、时间。没有运行测试时不得填写通过。

[需求](requirements.md) · [模块设计](design.md) · [模块约束](constraints.md) · [任务](tasks.md) · [验收](acceptance.md)
