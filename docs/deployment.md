# 启动与部署

## 本地骨架

前端 Node.js 24，执行 npm ci、npm run dev。后端 JDK21，使用自带 Maven Wrapper；local profile 无数据库，仅只读项目说明与健康探针。默认业务访问拒绝，MQTT认证回调始终返回 deny。

## Docker Compose

```powershell
Copy-Item .env.example .env
# 在本地修改 .env 中的密码和节点 cookie
docker compose up --build -d --wait --wait-timeout 120
```

前端 http://localhost:8088 ，API http://localhost:8080/api/v1/project ，EMQX管理端 http://localhost:18083 。数据库没有宿主端口。开发调试 MQTT 1883／WS 8083 仅绑定 loopback，所有 MQTT 客户端当前被拒绝。

镜像使用明确版本系列，更新时重新核对官方发行说明和许可证；EMQX5.8配置仅作本地骨架基线，上线前评估受支持版本。当前环境未启动 Docker Engine，不能声称整套容器已运行。

PostgreSQL、后端和EMQX带健康检查；前端和Broker等待后端就绪后启动。`--wait`等待实际就绪，避免容器进程刚创建就被当作服务可用。

## WSS 与 TLS 的后续接入

正式浏览器设备连接使用 WSS（通常8084）及受信任证书，实体设备使用 MQTT over TLS（通常8883）。这些监听器在本地骨架中禁用；不得把 WS 调试端口当成 WSS。

部署时由部署者提供证书和私钥，以只读卷挂载，配置对应监听器 ssl_options，开放指定入口后验证证书、主机名、认证、主题ACL和断线遗嘱。禁止关闭客户端证书校验。反向代理HTTPS、域名、备份和外网开放在具备部署条件后完成。

## 配置及依赖

DB_URL、DB_USER、DB_PASSWORD 仅在后端；外部模型 key 和 MQTT 服务凭据待相应模块实现后加环境变量，不放前端。EMQX认证和授权回调部署在内部网络。完成绑定、凭据及撤销逻辑前，保留默认拒绝。
