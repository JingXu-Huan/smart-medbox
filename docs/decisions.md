# 技术决策记录

| 编号 | 决策 | 理由及影响 |
| --- | --- | --- |
| ADR-001 | React + Three.js，Java + Spring Boot，PostgreSQL | 采用用户最终技术选择；不保留Vue、Go或MySQL备选实现 |
| ADR-002 | EMQX + MQTT 5.0 | 替代自建WebSocket设备网关；浏览器WSS、后续实体TLS |
| ADR-003 | 模块化单体 | 在统一事务和授权边界下先验证完整业务 |
| ADR-004 | 六个主题，其他后续规划 | 保持用户指定协议范围；未决业务确认通道明确留空 |
| ADR-005 | 本地演示与业务能力分开 | 骨架可启动，未实现的功能不返回假成功 |
| ADR-006 | 人工核对、来源审计和事件幂等 | 防止识别、重复投递及代办归属错误 |
| ADR-008 | 不使用物理外键，采用 ID 逻辑关联 | 关联完整性由应用服务经模块公开契约维护，历史外键通过后续迁移删除 |
| ADR-009 | 账号资料、登录标识、密码凭据和可撤销会话分表 | V3 兼容旧用户，为用户名密码及后续验证邮箱/手机号预留结构；不引入互斥患者/监护角色 |
| ADR-010 | 日志不入业务数据库，统一写入独立日志目录 | 删除数据库日志仓储/事务设计；业务记录自身保留归属，V4 仅移除历史空日志表 |
| ADR-011 | 登录策略注册表与公共可撤销会话 | 首个方式为用户名密码，独立凭据校验，复用签发/验证/撤销；采用显式 Bearer，无 cookie 会话 |
| ADR-012 | 功能模块内部使用独立 internal.infra 包 | 与 application/domain 同级封装本模块技术适配，沿用 external 模块边界，全局装配留在 bootstrap |

## ADR-007：本地文本提取 AgentLoop

使用 OpenAI 兼容 Chat Completions/function calling，经 submit_medication_plan 受限工具提交候选；修正循环有轮次、时间和响应字节预算。候选结构由 prescription.external 维护，未知字段保留空值，固定人工核对状态。仅 local/loopback 开发入口，无患者记录访问、保存、批准或发布；正式授权查询另行实现，不扩展 MQTT 主题。真实供应商兼容性与提取效果须实际联调后记录。

## ADR-009：账号与登录数据基础

app_user 保持稳定业务身份，新增状态、更新时间、最近登录时间、归档时间与 auth_version。登录标识按 USERNAME/EMAIL/PHONE 分表规范化并唯一，密码凭据单独保存带算法标识的编码结果；会话只保存高熵随机令牌的摘要及过期、撤销、auth_version 快照。用药人与监护人通过当前对象关系判定，同一账号可同时具备两种业务身份。

首个认证用例采用用户名加密码和服务端可撤销会话；邮箱/手机号须有完整验证流程后开放。旧用户保留资料，不生成登录名、默认密码或会话；账号归档暂不释放登录标识。V3 仅实现 schema，认证、限流、验证/找回、会话传递方式及监护同意流程尚未实现。登录和账号安全变更在应用层按用户行协调并复核凭据，禁止仅凭客户端标识或数据库中的 ACTIVE 状态放行。

该决策落实 CONST-04、CONST-06、CONST-07、CONST-10，不改变六主题协议或默认拒绝策略。完整结构与后续业务模型见 [数据模型](data-model.md)。

## ADR-010：日志与业务数据分离

用户进一步指定日志保存到独立目录：本地按 backend 目录启动时，默认为项目 logs/backend；MEDBOX_LOG_DIR 可覆盖目录。当前文件 smart-medbox.log，归档写 archive 子目录并按 UTC 日期/10MB 轮转、保留 14 天、归档上限 512MB，启动时检查清理。Docker 使用 /app/logs 与 backend-logs 持久化卷，镜像准备非 root 写权限；控制台保留日志副本。具体命令见 [日志部署](deployment.md#日志)，本轮未运行验证。

依据用户要求，运行、请求、认证、操作审计及 Agent 执行日志均通过 SLF4J/Logback 写入独立目录的 JSON 文件，按日期/大小轮转并限制保留期与归档总量，控制台保留副本；不建日志表、不使用 JDBC appender、不借业务 inbox/outbox 存放日志。当前采用 Spring Boot 内置 Logstash JSON 格式，无需新增日志平台依赖，参见 [Spring Boot 日志文档](https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.structured.logstash)。当前已配置目录、格式与轮转，尚未启动验证或接入日志采集平台。

业务追溯字段保留在业务记录本身，计划版本、取药确认、更正、库存台账和消息幂等/投递状态继续按业务语义持久化。成功操作日志在业务提交后输出，失败/拒绝记录实际结果；日志故障不回滚业务，不承诺外部日志和数据库原子提交。移除 AuditRecorder/AuditRepository/AuditEntry 的数据库审计设计，不集中制造日志业务模块。

V1 至 V3 保留历史校验和。V4 在事务锁内只移除空 audit_log 及随表移除的日志索引；存在历史行则失败并保留原数据，先导出核验，再由部署者明确清理和重试。本轮不连接数据库、不执行迁移，不丢弃历史日志。落实 CONST-04、CONST-06、CONST-07，并同步相应规格、事务设计和验收。

## ADR-011：可扩展登录与账号密码首个策略

LoginCommand 以显式命令表达登录输入，LoginStrategyRegistry 根据方法名选择 LoginStrategy，AccountAuthenticationService 在事务中统一签发会话。首个 PasswordLoginStrategy 使用 USERNAME，不使用 display_name、EMAIL 或 PHONE。新增方式补充命令、策略和独立 HTTP 入口，不修改公共会话流程。

密码适配器仅接受 {bcrypt} 编码，生成成本 12；旧 BCrypt 编码仍可匹配，未知编码和不存在的账号执行虚拟哈希校验后拒绝。连续 5 次失败锁定 15 分钟，按 app_user → 标识/凭据的锁顺序协调；失败结果在事务提交后抛出。入口 IP/全局限流暂未实现，不以账号锁定代替网关防滥用。

32 字节 SecureRandom 令牌经 URL-safe Base64 无填充编码，保存 SHA-256 摘要及当前 auth_version，12 小时绝对过期。客户端显式使用 Authorization: Bearer，不使用 cookie、HTTP Basic 或服务器 HttpSession；独立认证链采用 STATELESS，仅该链关闭 CSRF。其他链的既定 CSRF 与默认拒绝不变。认证按每次数据库语句快照校验当前状态；已开始处理的请求不宣称可被并发禁用即时中断，后续对象授权仍须逐次实现。

认证源码只在非 local 数据库配置装配；local 继续用于无数据库文本提取。注册/开通、改密、监护同意及邮箱/手机号验证留给后续用例；不提供默认账户。改密/禁用/归档实现时必须锁同一用户并递增 auth_version。实现与验证分开记录，不改写 V1–V4 迁移。关联 IDN-R09 至 IDN-R13 / CONST-01/02/04/06/07/09/10。

## ADR-012：模块内独立 infra 包（2026-12-03）

按用户选定的模块内组织方式，将 agent、device、event、identity、inventory、notification、prescription、project、report 的技术适配统一放在各自 internal.infra，与 application、domain 同级。web、mqtt、openai 等适配子包及其 design/constraints 随所属模块一起迁移；测试继续与被测实现同包，不为包名调整扩大实现可见性。

infra 依赖本模块的应用/领域端口及其他模块 external；application/domain 不依赖 infra。登录策略与认证用例保留在 identity.internal.application，密码/令牌/JDBC/HTTP 适配归 identity.internal.infra，全局安全链/过滤器仍归 bootstrap.security。既有 external、HTTP 路径、MQTT 六主题、迁移 SQL 和业务语义保持一致；这是 Java 内部包组织调整，不引入新的 Maven 模块。

规约、CONST-02、全局/模块 SDD 的包名、相对链接、任务和验收锚点同步更新。实际迁移与验证分别记录到 backend/tasks.md、backend/acceptance.md；未运行的构建/测试不标记为通过。关联 SYS-R10 / INFRA-AC01 至 INFRA-AC03 / CONST-01、CONST-02、CONST-09。

## ADR-013：管理端 RBAC 与设备数据来源（2026-12-03）

虚拟设备端和管理端保留独立入口；用户端为同一管理端按权限收缩后的视图。管理端由服务端同时检查操作权限、当前用药人/监护授权及设备绑定；MANAGER 不是跨患者数据的超级权限。角色与监护身份不互斥。V5 增加 RBAC 字典、映射、用户角色分配及历史绑定表，不自动为旧账号授予角色，不虚构旧绑定历史。关联 CONST-01/04/06/07/08/10、SYS-R11/12。

设备业务数据以服务端为来源；设备数据清单和接口由另一项工作独立设计，此处不确定 HTTP 路径、消息载荷或字段。现有 BroadcastChannel、本地初值和本地演示为旧原型，待替换，不能作为服务端数据或正式设备连接。

## ADR-014：虚拟设备端改用 Spring Boot WebSocket 直连协议（2026-12-03）

按最新决策，虚拟设备端与服务端的双向实时通信改为 **直连 Spring Boot WebSocket**（`ws(s)://{host}/ws/device/{deviceId}`），替代原 ADR-002 中的 EMQX / MQTT 5.0 链路，简化毕业设计开发与联调复杂度，同时保留原协议的核心数据不变量（公共信封、`messageId` 幂等、`bindingEpoch` 换绑隔离、`BigDecimal` 风格十进制字符串剂量 + 显式单位、RFC 3339 UTC 与 IANA 时区）。

- 协议规范沉淀于 [WebSocket 通信协议 v1.0](protocol/websocket-v1.md)，覆盖下行（计划与变更、用药提醒、监护人留言、业务入账回执 `SERVER_ACK`）与上行（六仓数量与重量遥测、用药计划完成确认、漏药事件、设备状态与离散事实事件）。
- 取药确认严格以盒端按下「确认」键为唯一触发源（`INTAKE_CONFIRMED`），开盖或称重变化仅作遥测与传感佐证，不直接生成取药入账。
- 现阶段协议与原型内置六个固定药品及单粒克重（白色药片 0.5g、双色胶囊 0.8g、绿色包衣片 0.3g、琥珀软胶囊 1.0g、蓝灰缓释片 0.6g、粉色糖衣片 0.4g），方便六仓独立测试；后续演进为服务端下发的权威药品目录。

## ADR-015：批次核对、称重校准及可靠上报（2026-12-03）

用户确认：点击确认代表用户自报当前药已服用；同次用药批次内各药逐项确认后，执行一次整体 double-check。该业务状态为用户声明，不表示系统有客观证据证明实际吞服。初始化每仓放一粒药得到模拟单粒重量；计划与实际重量推导数量不一致时由用户决定，保留原测量和选择。当前六种模拟药品可先在前端固定，业务计划和任务仍来自后端。

计划、任务及新增批次标识统一为 UUID；计划仅设备完成应用并返回 APPLIED 后才能标记设备已应用。除心跳及服务端 ACK 本身外，设备所有业务上行包括计划/留言回执、状态、遥测、进度及确认均持久化、稳定消息 ID、等待服务端 ACK 后出队；消息与任务业务效果分别幂等。设备独立 JWT 有效期 3 天，在线定时续期，撤销/换绑立即失效；握手传递与续期机制后来由 ADR-016 定案。语音留言服务端持久化并关联用户，浏览器缓存一份；联网时撤权后不得继续凭缓存访问；离线无法即时获知撤权，缓存访问有效期须明确。断线重放保留事件产生时原连接（离线产生为 null），服务端额外记录实际接收连接；eventSeq 按设备和绑定纪元递增，换绑进入新纪元后从 1 计数。上述为目标，未实现及验证。

## ADR-016：设备 JWT 首帧认证与版本作用域（2026-12-03）

用户确定计划版本按设备及绑定纪元递增：每个 `(deviceId, bindingEpoch)` 的首个版本为 1，所有计划新建、变更、暂停、恢复和取消共用同一递增序列；同一纪元切换 planId 不归零。换绑后新纪元另起序列。V1 既有 UNIQUE(device_id,binding_epoch,version) 与此一致，服务端须锁设备行并在同一事务校验绑定、分配版本和写入 outbox；取消后仍保留版本高水位。重复消息按稳定 commandId 幂等。

设备 JWT 选择 72 小时有效、WSS 首帧认证、到期前 24 小时内续期；配对码由授权用户签发，服务端保存可撤销设备会话及配对码摘要。JWT 不出现在 URL、日志或业务持久队列，更新设备已认证连接前须先持久化新 token 并成功完成 AUTH_UPDATE。详细流程和失败处理见 [设备鉴权设计](device-authentication-design.md)。本决策是设计目标，源码和迁移尚未实现或验证。
