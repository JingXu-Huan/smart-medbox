# prescription.internal.infra.persistence：设计

使用 MyBatis-Plus Mapper 与参数化 SQL 实现所属模块的管理端持久化端口；行锁、幂等约束、JSONB 和事务边界遵循[模块设计](../../../design.md)。数据库结构由 Flyway 管理，测试与验收记录集中于模块文档。
