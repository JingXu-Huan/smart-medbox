# project.infrastructure.web：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../../requirements.md) · [模块设计](../../../design.md) · [模块约束](../../../constraints.md) · [任务](../../../tasks.md#medbox-project-internal-infrastructure-web) · [验收](../../../acceptance.md#medbox-project-internal-infrastructure-web)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与现状

包名为 `project.internal.infrastructure.web`。已存在 ProjectController，构造注入 ProjectQuery。

## HTTP 契约

```json
{
  "name": "smart-medbox",
  "stage": "scaffold",
  "businessReady": false,
  "database": "PostgreSQL",
  "protocol": "MQTT 5.0",
  "topics": [
    "medbox/{id}/cmd/plan",
    "medbox/{id}/cmd/remind",
    "medbox/{id}/event/ack",
    "medbox/{id}/event/intake",
    "medbox/{id}/event/device",
    "medbox/{id}/state/online"
  ]
}
```

字段顺序不是约束；字段名、类型、内容和 topics 顺序保持当前契约。没有请求体或业务对象参数，因此此接口不构造患者授权上下文。

## 设计与异常

安全过滤器允许此 GET。ProjectController → ProjectQuery → ProjectQueryService → DeviceProtocolQuery；返回 ProjectInfo 由框架序列化。

不在 Controller 捕获错误后返回伪造项目数据。全局稳定错误/traceId 方案当前未实现，有需要时与 bootstrap 统一设计。
