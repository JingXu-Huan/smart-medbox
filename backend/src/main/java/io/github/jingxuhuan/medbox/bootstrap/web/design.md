# 管理端错误响应装配

仅为管理端新 Controller 提供稳定 code/traceId 与 no-store 错误响应。不查询业务表、不记录健康信息；业务异常只依赖各模块 external。
