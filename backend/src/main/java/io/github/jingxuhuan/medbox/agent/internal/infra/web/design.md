# 本地候选提取 HTTP 设计

LocalExtractionController 仅在 local profile 注册 POST /api/v1/agent/medication-plans/extract。local 配置绑定 127.0.0.1、关闭转发头处理，独立安全链仅允许 loopback 的精确 POST 路径。

输入只有 sourceText、timezone、referenceDate；未知字段（包括 actorId、patientId、approved）和错误类型拒绝。Controller 仅映射请求及失败，调用 external.MedicationPlanExtraction。

成功返回 ExtractionResult，状态仅 PENDING_REVIEW。错误返回 code、message、traceId：非法输入 400，禁用/缺配置/供应商不可用 503，超时 504，拒绝/轮次耗尽 422，协议或其他供应商拒绝 502。日志仅包含错误代码及 traceId，不附原文或供应商正文。

其他环境不注册入口，默认安全链拒绝。当前没有正式患者对象授权、来源查询或审计写入能力，本地入口不能接入患者记录或暴露为线上业务 API。

[本包约束](constraints.md) · [完整请求与候选结构](../../../../../../../../../../../../docs/medication-plan-extraction.md) · [模块设计](../../../design.md) · [任务](../../../tasks.md) · [验收](../../../acceptance.md)
