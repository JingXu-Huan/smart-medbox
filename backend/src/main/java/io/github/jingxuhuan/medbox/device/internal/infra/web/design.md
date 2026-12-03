# device.infra.web：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-device-internal-infra-web) · [验收](../../../acceptance.md#medbox-device-internal-infra-web)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

包名为 `device.internal.infra.web`。MqttAccessController 是默认拒绝的认证/授权骨架，不代表设备鉴权已经实现。

## 当前契约

| 内容 | 当前行为 |
| --- | --- |
| 实现 | MqttAccessController.deny()，包可见 |
| 输入 | 当前没有请求 DTO 或参数，任何载荷都不构成允许依据 |
| 输出 | 单字段 JSON，result 字符串为 deny |
| 安全入口 | POST 两路径 permitAll，且仅两路径忽略 CSRF |
| 副作用 | 无数据库、MQTT 和业务写入 |

permitAll 只表示 HTTP 请求可到达拒绝式 Controller。未来 Broker 来源保护、认证字段、错误/忽略语义和回调协议细节需对照选定 EMQX 配置定案。

## 后续实现设计

1. 定义 Broker 请求 schema、可信调用来源和认证/授权两个用例。
2. 由应用层核验设备凭据、当前绑定、纪元和撤销状态。
3. ACL 根据协议只允许设备自身主题和指定发布/订阅方向，拒绝通配符和其他设备。
4. 明确回调失败/超时的拒绝行为，再开放经过测试的允许分支。

## 本轮源码责任

新增 DeviceManagementController 仅映射 GET/POST 患者提醒偏好，调用 device.external.DeviceManagement；DeviceManagementErrorAdvice 返回稳定错误码/traceId 与 no-store，不改变已有配对 Controller。

## 管理端绑定结果（DEV-R10）

当前绑定、确认状态及确认取消的 HTTP 路由委托设备应用服务处理，使用用户 Bearer 安全链和 `Cache-Control: no-store`。应用层对目标患者逐次授权并检查指针、历史和幂等事实；`BINDING_HISTORY_INCONSISTENT` 映射为 409，不把异常转为无绑定或取消成功。实际 API、迁移及并发联调尚未执行。
