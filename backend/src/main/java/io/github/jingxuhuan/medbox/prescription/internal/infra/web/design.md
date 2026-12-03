# prescription.internal.infra.web：设计

HTTP 仅映射 /api/v1/patients/{patientId} 下本模块接口，调用所属应用用例。身份只从服务端 AuthenticatedActor 取得。具体契约见仓库 docs/management-backend-api.md，任务与验收集中在模块文档。
