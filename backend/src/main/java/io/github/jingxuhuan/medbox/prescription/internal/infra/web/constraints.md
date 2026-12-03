# HTTP 适配约束

继承 [上级约束](../constraints.md) 与 [模块约束](../../../constraints.md)。Controller 不读表、不实现业务规则，所有响应 Cache-Control: no-store；错误由 bootstrap 的管理接口错误适配统一返回 code/traceId，不包含堆栈或请求内容。
