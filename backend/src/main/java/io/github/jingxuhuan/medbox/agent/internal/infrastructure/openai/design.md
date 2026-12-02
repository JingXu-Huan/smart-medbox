# OpenAI 兼容模型适配

本包实现 application.ModelClient 与 CandidateCodec，使用 JDK HttpClient 和 Spring Boot 4 的 Jackson 3。依赖方向为本包 → 应用端口 / prescription.external，不暴露 SDK 类型。

- AgentModelConfiguration 绑定 medbox.agent 配置、提供 LoopLimits 和模型客户端，加载 resources/agent/medication-plan-tool.json。
- OpenAiCompatibleModelClient 使用 POST {base-url}/chat/completions、Bearer key、tools 和 tool_choice=auto。返回 tool_calls 映射成模型回合，保留 reasoning_content 供要求回放的供应商使用；具体供应商扩展仍需真实联调。
- JSON 序列化消息时保留 assistant 工具请求及 tool_call_id。不启用流式或 Responses API，不要求供应商支持 strict schema 扩展。
- JsonCandidateCodec 检查所有键、字段类型、长度和日期，再构造处方模块的候选 DTO。上下文时区/参考日期由服务端复制，工具不能改写。
- HTTP 响应在接收过程中限制字节数；异步 future 的超时覆盖响应体，不能只等响应头。禁止自动重定向，错误不附供应商正文。

[模块设计](../../../design.md) · [本包约束](constraints.md) · [数据结构与配置](../../../../../../../../../../../../docs/medication-plan-extraction.md) · [任务](../../../tasks.md) · [验收](../../../acceptance.md)

本轮已落实现与测试源码，未运行检查/测试，未调用真实供应商。
