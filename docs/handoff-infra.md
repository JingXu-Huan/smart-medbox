# 基础设施搭建交接：PostgreSQL、反向代理与局域网联调环境

状态：基础设施交接，待搭建与实际验证。适用 `CONST-01/04/06/07/10`、`ADR-010/011/014/017`、`infra/AGENTS.md` 与 `docs/deployment.md`。本文仅定义待落地的基础设施变更、环境变量、联调初始化边界与验收命令，不宣称任何容器、迁移或跨机联调已执行。

---

## 1. 当前基线与核心缺口

当前仓库具备基础的 `compose.yaml`、`.env.example`、`backend/Dockerfile`、`frontend/Dockerfile` 与 `frontend/nginx.conf`，但尚不足以直接跑通已实现的 **V8 盒端扫码配对 + `ws-ticket` WebSocket 联调**：

| 组件 / 文件 | 现状 | 缺失项与改造目标 |
| --- | --- | --- |
| [frontend/nginx.conf](../frontend/nginx.conf) | 仅代理 `/` 与 `/api/` | 缺少 `/ws/` WebSocket 升级转发；需要透传 `Upgrade`、`Connection` 与 `Sec-WebSocket-Protocol`（承载 `medbox.v1, medbox.ticket.<ticket>`），并关闭响应缓冲与敏感请求头日志 |
| [compose.yaml](../compose.yaml) | `frontend` 锁 `127.0.0.1:8088:80`，`backend` 锁 `127.0.0.1:8080:8080`，未透传新环境变量，强依赖 `emqx` | 需补充 `MEDBOX_DEVICE_JWT_SECRET`、`MEDBOX_CORS_ALLOWED_ORIGIN_PATTERNS` 等变量；支持通过本地 `.env` 显式切换局域网监听地址（默认保持 `127.0.0.1`）；将 `emqx` 划入可选 profile（避免仅测 WebSocket 时强拉 EMQX） |
| [.env.example](../.env.example) | 仅含 DB / EMQX / Agent / 日志变量 | 需补充 `MEDBOX_DEVICE_JWT_SECRET`（≥32 字节占位）、`MEDBOX_DEVICE_JWT_ISSUER/AUDIENCE/KID`、`MEDBOX_CORS_ALLOWED_ORIGIN_PATTERNS` 与可选宿主监听变量 |
| PostgreSQL + Flyway V1–V8 | V1–V8 迁移源码均已就位，均未执行 | 需拉起 PostgreSQL 17，跑通 V1–V8 迁移，并执行全量含 DB 集成测试（`DatabaseSmokeTest`、`AccountAuthenticationIntegrationTest`、`DevicePairingIntegrationTest`） |
| 局域网测试账号初始化 | `V5` 预置角色权限，无默认账号/密码（符合 `CONST-04`） | 需提供**独立于 Flyway 的本地测试库手工初始化脚本**，生成 `MANAGER`、`USER` 与 `ACTIVE` 监护对象，严禁写进迁移或硬编码默认密码 |
| 管理端 `/admin` 登录与扫码接入 | 当前 `ManagementApp.tsx` 仍为本地演示入口，可正常 `npm run build` | 完成 [管理端跨浏览器配对规格](management-pairing-frontend.md) 接入后即可进行跨浏览器端到端联调 |

---

## 2. 必须落地的配置改造

### 2.1 `frontend/nginx.conf`（支持同源 `/api/` + `/ws/` 升级转发）

- 新增 `location /ws/` 代理至 `http://backend:8080`：
  - `proxy_http_version 1.1;`
  - `proxy_set_header Upgrade $http_upgrade;`
  - `proxy_set_header Connection "upgrade";`
  - `proxy_set_header Host $http_host;`（保留浏览器访问端口，供 WebSocket 同源校验）
  - `proxy_set_header X-Real-IP $remote_addr;`
  - `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`
  - `proxy_set_header X-Forwarded-Proto $scheme;`
  - `proxy_read_timeout 120s;`、`proxy_send_timeout 120s;`（覆盖 30 秒心跳周期）
  - `proxy_buffering off;`
- `/api/` 保持透传 `Host`、`X-Real-IP`、`X-Forwarded-For`、`X-Forwarded-Proto`，不缓存敏感响应（配合后端 `Cache-Control: no-store`）。
- **日志脱敏**：Nginx 访问日志不得记录 `Authorization`、`X-Pairing-Claim`、`Sec-WebSocket-Protocol` 请求头或请求体；确认 `wsTicket` 不出现在 URL 查询串中。

### 2.2 `compose.yaml` 与 `.env.example`

1. **`backend` 服务新增环境变量**：
   - `MEDBOX_DEVICE_JWT_SECRET: ${MEDBOX_DEVICE_JWT_SECRET:?set >=32-byte random secret in .env}`（至少 32 字节 / 256 位随机字符串，禁止默认值；未配置时后端默认拒绝签发/验签并返回 503）
   - `MEDBOX_DEVICE_JWT_ISSUER: ${MEDBOX_DEVICE_JWT_ISSUER:-smart-medbox}`
   - `MEDBOX_DEVICE_JWT_AUDIENCE: ${MEDBOX_DEVICE_JWT_AUDIENCE:-medbox-device}`
   - `MEDBOX_DEVICE_JWT_KID: ${MEDBOX_DEVICE_JWT_KID:-dev-hs256-1}`
   - `MEDBOX_CORS_ALLOWED_ORIGIN_PATTERNS: ${MEDBOX_CORS_ALLOWED_ORIGIN_PATTERNS:-}`（同源走 Nginx/Vite 代理时保持留空；跨源局域网测试仅填明确来源，禁止生产填 `*`）
2. **端口与监听边界（默认安全、局域网可按需显式开放）**：
   - `frontend`：`${FRONTEND_BIND_ADDR:-127.0.0.1}:${FRONTEND_PORT:-8088}:80`（默认仅 loopback；局域网双机联调时在本地 `.env` 设为本机局域网 IP 或 `0.0.0.0`）。
   - `backend`：`${BACKEND_BIND_ADDR:-127.0.0.1}:${BACKEND_PORT:-8080}:8080`（默认仅 loopback；通过 `frontend` Nginx 同源访问时，局域网通常只需开放前端入口端口，不必直接暴露 8080）。
   - `postgres`：保持仅容器内网访问；若需本机直接运行 `.\mvnw.cmd test` 跑 DB 集成测试，可提供独立 `compose.dev-db.yaml` 覆盖文件将 `127.0.0.1:5432:5432` 仅暴露到 loopback，严禁暴露 `0.0.0.0:5432`。
3. **EMQX 可选化**：
   - 给 `emqx` 服务增加 `profiles: ["mqtt"]`，默认 `docker compose up` 只起 `postgres`、`backend`、`frontend`，需要 MQTT 骨架调试时用 `docker compose --profile mqtt up`。
4. **日志卷保持不变**：
   - 继续使用独立 `backend-logs:/app/logs` 命名卷与非 root `medbox` 用户，不写业务数据库；清理容器时禁止无意带 `-v` 误删日志卷与数据库卷。

### 2.3 局域网 HTTPS / 摄像头扫码说明

- **普通局域网 HTTP 联调（推荐起步）**：
  - 访问 `http://<宿主机局域网IP>:8088/`（3D 药盒）与 `http://<宿主机局域网IP>:8088/admin`（管理端），前后端同源经 Nginx 转发 `/api/` 与 `/ws/`。
  - 注意浏览器在非 `HTTPS` / 非 `localhost` 的局域网 HTTP 下通常禁用摄像头 `getUserMedia`，管理端此时使用**复制短口令**或**粘贴完整 `medbox://bind?...` URI** 完成全流程测试。
- **局域网真机摄像头扫码（可选进阶）**：
  - 如需在手机或第二台电脑上直接调用浏览器摄像头，需在本地使用 `mkcert` 等工具签发局域网 IP 证书并由测试终端信任根证书，以只读卷挂载到反向代理（如 Nginx 443 端口）开启 `HTTPS` + `WSS`；证书与私钥绝对不得提交进 Git。

---

## 3. 数据库初始化与本机联调种子边界

- **Flyway 迁移**：非 `local` profile 启动后端即按顺序执行 `V1`–`V8`（`V4` 遇非空历史 `audit_log` 会主动停止保护数据，不可跳过）。
- **测试账号准备（禁止入迁移、禁止固定弱口令）**：
  - 在本地独立脚本（如 `infra/scripts/seed-local-dev.sql` 或交互脚本，仅用于本地测试库手工执行、不在 Flyway 路径下）中按以下结构准备合成测试账号，密码由操作者现场生成并以成本 12 的 `{bcrypt}$2a$12$...` 编码写入：
    1. **管理账号**（`app_user` `ACTIVE` + `user_login_identifier` `USERNAME` + `user_password_credential` `{bcrypt}` + `user_role_assignment` 赋 `MANAGER`）
    2. **只读普通账号**（同上，但赋 `USER` 角色，用于验证无 `device.bind` 权限时被前端隐藏且被后端 `403` 拒绝）
    3. **被监护用药人账号**（`app_user` `ACTIVE`，无需登录凭据 + `guardianship` 状态 `ACTIVE`，`guardian_id = 管理账号`）
- **密钥生成参考（PowerShell 本地生成随机 32 字节 Base64URL 密钥）**：
  ```powershell
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
  [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
  ```

---

## 4. 启动顺序与验收清单（逐项记录真实执行结果）

1. **数据库与迁移验收**：
   - 启动 PostgreSQL（容器或本机 17），确认 `pg_isready` 健康。
   - 在 `backend` 目录配置 `DB_URL`、`DB_USER`、`DB_PASSWORD`、`MEDBOX_DEVICE_JWT_SECRET`（≥32 字节），运行后端启动或集成测试。
   - 查询 `flyway_schema_history` 确认版本 `1`–`8` 全部 `success = true`，且无物理外键：
     ```sql
     SELECT version, description, success, installed_on
     FROM flyway_schema_history ORDER BY installed_rank;
     ```
2. **后端全量测试验收（含真实 PostgreSQL 集成测试）**：
   - 在 `backend` 目录执行（设置 `DB_PASSWORD` 激活原本跳过的 21 项 DB 测试）：
     ```powershell
     $env:DB_PASSWORD = '<local-db-password>'
     .\mvnw.cmd test
     ```
   - 核验 `DatabaseSmokeTest`、`AccountAuthenticationIntegrationTest`、`DevicePairingIntegrationTest` 全部通过（0 失败、0 错误、0 跳过）。
3. **容器整栈启动验收**：
   - 复制 `.env.example` 为本地 `.env` 并填入随机密码与 `MEDBOX_DEVICE_JWT_SECRET`。
   - 确认前端 `ManagementApp.tsx` 就位且 `npm run build` 通过后，执行：
     ```powershell
     docker compose up --build -d --wait --wait-timeout 120
     ```
   - 验证：
     - `GET http://<host>:8088/api/v1/project` 返回 200；
     - `GET http://<host>:8088/actuator/health`（或后端 `8080/actuator/health`）返回 `UP`；
     - 未登录调用 `POST /api/v1/device-bindings/preview` 返回 `401 INVALID_SESSION`。
4. **局域网双端配对与上线验收**：
   - 浏览器 A 打开 `/`（3D 药盒），按确认键开启 180 秒配对码（确认响应来自真实服务端而非本地演示）。
   - 浏览器 B（另一浏览器或局域网另一台电脑）打开 `/admin`，账号密码登录 → 确认 `/api/v1/auth/login/password` 与 `/api/v1/auth/me` 返回角色、权限、可选用药人 → 选定用药人 → 扫码或粘贴短口令/URI 预检 → 核对特征码后确认绑定。
   - 观察浏览器 A 自动轮询到 `CONFIRMED` → 领取 72 小时设备 JWT 存入 IndexedDB → 播放双声上行音与六仓暖白齐亮 1 秒 → 换取 30 秒 `ws-ticket` 经 `Sec-WebSocket-Protocol` 建立 `/ws/device/{id}` 连接并收到 `SESSION_WELCOME`（显示 `WS 在线`）。
   - 补充验证异常项：普通 `USER` 角色被 `403` 拒绝、过期/取消配对码返回 `410`、重复 `Idempotency-Key` 不增纪元、管理端解绑/换绑后浏览器 A 的 WebSocket 被即时以 `4002` 断开且旧 JWT 无法再换 `ws-ticket`。
5. **日志与安全边界复查**：
   - 检查 `logs/backend/smart-medbox.log`（或容器 `backend-logs` 卷）及 Nginx 日志，确认无密码、用户 Bearer、`claimToken`、设备 JWT 或 `wsTicket` 明文出现。
