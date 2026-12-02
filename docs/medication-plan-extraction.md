# 用药计划候选提取与 AgentLoop

## 范围与原则

关联 CONST-01、CONST-02、CONST-03、CONST-07、CONST-09。输入为调用者主动提供的文本，不读取患者/处方记录、不保存原文、不发布计划、不下发设备命令。人工核对与正式对象授权仍是后续业务前提。

AgentLoop 使用兼容 OpenAI Chat Completions 的 function calling；供应商模型需支持 tools/tool_calls。供应商通过 base URL、API key 和 model 配置，不绑定某个 SDK。API key 只保留在后端环境中。

## 候选计划与执行计划

候选结构 `MedicationPlanCandidate` 归 prescription.external，允许未知字段为空：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| schemaVersion | string | 当前为 1.0，由服务端设置 |
| timezone | IANA string | 请求明确提供，由服务端复制，不由模型猜测 |
| referenceDate | ISO date/null | 可选参考日期；缺失时不把相对日期解析成猜测日期 |
| medications | array | 识别到的用药条目，最多 32 条 |
| warnings | string[] | 模型保留的原文歧义，不能替代服务端校验 |

每个 medications 条目：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| name | string | 药名，必须出现在 sourceQuote 中 |
| strength | string/null | 原文药品规格 |
| dose.quantity | decimal string/null | 单次用量；通过 BigDecimal 校验，不用浮点数 |
| dose.unit | string/null | 片、粒、毫升等原文明确单位 |
| route | string/null | 原文用法，如口服 |
| frequencyText | string/null | 原文频次，保留隔日、每周、按需等表达 |
| timesPerDay | integer/null | 仅原文明示的每天次数，不能用来猜时刻 |
| times | HH:mm string[] | 仅原文明示的时刻，未知为 [] |
| startDate / endDate | ISO date/null | 原文明示或有 referenceDate 可确定的日期 |
| slot | integer/null | 1–6；原文未说明则为 null |
| instructions | string/null | 原文注意事项 |
| sourceQuote | string | 必须是输入中的连续原文片段；作为核对依据 |

缺失信息返回 `reviewIssues`，包括字段路径、稳定代码和说明。语法或语义错误进入有限轮修正；信息确实缺失则保留 null/[] 并结束提取。返回状态始终为 PENDING_REVIEW，不能据此批准或发布。

人工核对后的设备执行计划沿用 [MQTT 协议](protocol/mqtt-v0.1.md)：由服务端结合绑定与审批生成 planId、planVersion、bindingEpoch、effectiveAt、validUntil、timezone，以及 tasks 中的 taskId、slot、scheduledAt、windowEnd、quantity、unit。具体任务时间为 UTC Instant；候选中的本地时刻不能直接当作设备任务。

## AgentLoop

1. 校验输入文本、IANA 时区、轮次和总预算；构造系统指令与不可信原文消息。
2. 请求 POST {base-url}/chat/completions，提供唯一工具 submit_medication_plan。
3. 将模型的 assistant/tool_calls 消息放入当前请求的会话历史。未知工具不执行，并返回受限错误反馈。
4. 工具参数经过严格字段/类型解析，再调用 prescription.external.CandidatePlanValidator 检查用量、日期、仓位、原文证据和缺失项。
5. 有格式/语义错误时通过对应 tool_call_id 回传问题，模型可修正；没有错误则返回待人工核对候选。
6. 超时、供应商错误、拒绝、响应过大或达到轮次上限时返回稳定错误，不伪造结果。

默认最多 4 轮，每轮最多 4 个工具请求、20 秒调用超时、60 秒总预算；文本最多 16000 字符，响应最多 1 MiB。仅一个提交候选工具，没有 SQL、代码执行或发布权限。数量偏差与原文歧义不能由重试补造事实。

## 本地调用

仅 local profile 注册 POST /api/v1/agent/medication-plans/extract，且只接受 loopback 来源。忽略转发头，不把 X-Forwarded-For 作为允许依据。默认禁用模型调用；其他环境此入口仍由默认安全链拒绝。

请求示例使用合成文本：

```json
{
  "sourceText": "合成药物A，每次1片，口服，每日2次，08:00和20:00，2026-12-03至2026-12-09。放入2号仓。",
  "timezone": "Asia/Shanghai",
  "referenceDate": "2026-12-02"
}
```

成功响应包含 extractionId、status=PENDING_REVIEW、candidate、reviewIssues、model、promptVersion 和 turns。示例候选：

```json
{
  "schemaVersion": "1.0",
  "timezone": "Asia/Shanghai",
  "referenceDate": "2026-12-02",
  "medications": [{
    "name": "合成药物A",
    "strength": null,
    "dose": {"quantity": "1", "unit": "片"},
    "route": "口服",
    "frequencyText": "每日2次",
    "timesPerDay": 2,
    "times": ["08:00", "20:00"],
    "startDate": "2026-12-03",
    "endDate": "2026-12-09",
    "slot": 2,
    "instructions": null,
    "sourceQuote": "合成药物A，每次1片，口服，每日2次，08:00和20:00，2026-12-03至2026-12-09。放入2号仓。"
  }],
  "warnings": []
}
```

后端进程环境中设置 AGENT_ENABLED=true、AGENT_BASE_URL（通常含 /v1）、AGENT_API_KEY、AGENT_MODEL，再使用 local profile 启动。根目录 .env 由 Compose 使用，直接运行 Maven 不会自动加载该文件。此入口不接收 patientId/actorId，不替代正式鉴权 API。

在 backend 目录启动，以下供应商地址、密钥和模型名需替换为自己的配置：

```powershell
$env:AGENT_ENABLED = "true"
$env:AGENT_BASE_URL = "https://provider.example/v1"
$env:AGENT_API_KEY = "<your-api-key>"
$env:AGENT_MODEL = "<model-with-function-calling>"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"
```

另一个 PowerShell 中提交合成文本：

```powershell
$extractionBody = @{
  sourceText = "合成药物A，每次1片，口服，每日2次，08:00和20:00，2026-12-03至2026-12-09。放入2号仓。"
  timezone = "Asia/Shanghai"
  referenceDate = "2026-12-02"
} | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8080/api/v1/agent/medication-plans/extract" `
  -ContentType "application/json; charset=utf-8" `
  -Body ([System.Text.Encoding]::UTF8.GetBytes($extractionBody))
```

## 验收与边界

- AGT-AC04：一次合法 tool call 得到待核对候选，无发布或持久化副作用。
- AGT-AC05：非法数量、仓位、日期或伪造引用收到校验反馈；修正后可返回。
- AGT-AC06：未知工具/提示注入不执行任意动作，轮次耗尽明确失败。
- AGT-AC07：未知剂量、时间、日期或仓位保留空值并列出缺失项；每日次数不生成默认时刻。
- AGT-AC08：供应商状态码、超时、拒绝、无效 JSON、重复工具 ID 和超大响应映射稳定错误，不回传供应商正文、原文或密钥。
- AGT-AC09：本机 local 入口可按开关调用；默认禁用返回明确不可用，非 local/非 loopback 不开放。
- RX-AC04：候选结构与设备执行快照分开；数量使用定点十进制语义，原文证据与药名可核对。

测试状态：已补充 AgentLoop、JSON 参数、候选策略、HTTP 适配和安全入口测试源码；本轮未运行构建、格式化或测试，未调用真实供应商。

## 协议依据

[OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling)；本实现使用其中 Chat Completions 消息格式，不要求供应商支持 Responses API。
