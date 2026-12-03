# 启动与部署

## 本地骨架

前端 Node.js 24，执行 npm ci、npm run dev。后端 JDK21，使用自带 Maven Wrapper；local profile 无数据库，仅只读项目说明与健康探针。默认业务访问拒绝，MQTT认证回调始终返回 deny。

## 数据库迁移

PostgreSQL 结构由 Flyway 管理：[V1–V7 迁移目录](../backend/src/main/resources/db/migration)。默认数据库配置中 Flyway 在后端启动时按版本执行待应用迁移；`local` profile 禁用数据库和 Flyway，启动它不会应用 V7。已有迁移不改写、不手工跳过版本。

V4 只移除空的历史 `audit_log`；若该表有记录，V4 会以 `LEGACY_AUDIT_LOG_NOT_EMPTY` 停止，保留原数据。先导出并核验，再由部署者明确处理历史记录后重试；不能通过绕过 V4 来运行后续迁移。V5 增加角色权限和设备绑定历史，V6 适配 WebSocket 发件箱，V7 增加设备授权会话及一次性配对码摘要，不自动创建会话、配对码或 JWT。V7 字段与约束见[数据模型](data-model.md#v7设备授权会话与配对码迁移源码未执行)。

数据库已配置并完成启动后，可在目标数据库中只读查看迁移记录：

```sql
SELECT version, description, success, installed_on
FROM flyway_schema_history
WHERE version IN ('5', '6', '7')
ORDER BY installed_rank;
```

`success = true` 只证明对应迁移已记录为成功，不代表设备配对、JWT 认证、续期或 WebSocket 业务已经实现。当前未连接目标数据库，V7 迁移及相关验证未执行；无记录或查询失败时不能声称迁移完成。

## Docker Compose

```powershell
Copy-Item .env.example .env
# 在本地修改 .env 中的密码和节点 cookie
docker compose up --build -d --wait --wait-timeout 120
```

前端 http://localhost:8088 ，API http://localhost:8080/api/v1/project ，EMQX管理端 http://localhost:18083 。数据库没有宿主端口。开发调试 MQTT 1883／WS 8083 仅绑定 loopback，所有 MQTT 客户端当前被拒绝。

镜像使用明确版本系列，更新时重新核对官方发行说明和许可证；EMQX5.8配置仅作本地骨架基线，上线前评估受支持版本。当前环境未启动 Docker Engine，不能声称整套容器已运行。

PostgreSQL、后端和EMQX带健康检查；前端和Broker等待后端就绪后启动。`--wait`等待实际就绪，避免容器进程刚创建就被当作服务可用。

## 日志

后端使用独立日志输出目录，文件为逐行 Logstash JSON，控制台保留同样的日志副本，不写业务数据库。配置使用 [Spring Boot 文件日志与轮转](https://docs.spring.io/spring-boot/reference/features/logging.html)，当前未接入额外日志平台；本轮未启动验证。

- 本地按 README 从 backend 目录启动时，默认写入项目根目录的 `logs/backend/smart-medbox.log`。相对路径按进程工作目录解析；从其他目录启动时，通过 `MEDBOX_LOG_DIR` 指定绝对目录。
- Docker 内写入 `/app/logs/smart-medbox.log`，Compose 挂载独立 `backend-logs` 命名卷。镜像预建目录并交给 medbox 用户，卷首次初始化沿用目录权限，不需要以 root 运行后端。容器重建保留日志卷；`docker compose down -v` 会删除包括日志在内的命名卷，保留记录时不要使用该选项。
- 当前文件名为 `smart-medbox.log`；按 UTC 日期或达到 10MB 归档至 `archive/smart-medbox.<日期>.<序号>.log.gz`，保留 14 天，归档总量上限 512MB，启动时检查清理。该上限针对归档，不包含当前活动日志。
- 本地用 `Get-Content ./logs/backend/smart-medbox.log -Tail 100 -Wait` 查看（从项目根目录执行）；容器可用 `docker compose exec backend tail -n 100 /app/logs/smart-medbox.log`，控制台副本仍可通过 `docker compose logs --tail 100 backend` 查看。日志目录及压缩归档已忽略，不进入 Git。

本地覆盖目录示例（在 backend 目录执行）：

```powershell
$env:MEDBOX_LOG_DIR = 'D:/Logs/smart-medbox'
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"
```

操作日志字段按事件名、结果、错误码、traceId 及获准的内部 ID 白名单选择；不记录密码、令牌、凭据摘要、处方全文或供应商正文。成功操作日志在业务提交后输出，业务归属与更正历史保留在对应业务记录中。

数据库升级至 V4 会移除空 audit_log；如果存在历史行，迁移以 `LEGACY_AUDIT_LOG_NOT_EMPTY` 失败并保留数据。先导出并核验历史日志、保存到数据库外的归档位置，再明确清理旧表数据并重试；迁移不会自动删除非空表。本轮未执行迁移。

## WSS 与 TLS 的后续接入

正式浏览器设备连接使用 WSS（通常8084）及受信任证书，实体设备使用 MQTT over TLS（通常8883）。这些监听器在本地骨架中禁用；不得把 WS 调试端口当成 WSS。

部署时由部署者提供证书和私钥，以只读卷挂载，配置对应监听器 ssl_options，开放指定入口后验证证书、主机名、认证、主题ACL和断线遗嘱。禁止关闭客户端证书校验。反向代理HTTPS、域名、备份和外网开放在具备部署条件后完成。

## 配置及依赖

### 同源反向代理与 WebSocket 来源校验

Nginx 将浏览器原始 `Host`（包含显式端口）转发给后端，以便局域网非默认端口下的 WebSocket 同源校验与浏览器 Origin 一致；不通过放宽 Origin 白名单来绕过校验。反向代理传递子协议中的一次性票据且不写入日志；前端重新部署时不重置数据库或设备授权。真实 TLS 终止和转发头信任仍需在部署环境中单独配置验证。

2026-12-03 局域网调试记录：原代理省略端口后，设备票据成功签发但 WebSocket 握手返回 403；修正代理头并重新部署前端后，已观察到设备自动连接，管理端当前设备查询返回 `ONLINE`。本次仅验证已有配对后的握手与在线状态，不代表业务数据同步或完整端到端验收通过。

DB_URL、DB_USER、DB_PASSWORD 仅在后端；外部模型 key 和 MQTT 服务凭据待相应模块实现后加环境变量，不放前端。EMQX认证和授权回调部署在内部网络。完成绑定、凭据及撤销逻辑前，保留默认拒绝。

### Compose CI（CONST-08/09）

CI 使用默认 WebSocket 拓扑（PostgreSQL、后端、前端），不启用历史 `mqtt` profile。使用仅本次运行有效的随机设备签名密钥，通过真实 Compose 启动及 Flyway 初始化检查后端 readiness、前端同源 API 代理和未携带票据的 WebSocket 握手应返回 401。此检查不等同于已配对设备的业务消息端到端验收。
