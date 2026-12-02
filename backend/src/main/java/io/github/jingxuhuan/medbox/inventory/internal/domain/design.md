# inventory.internal.domain：设计

## AI 开发阅读入口

[本包约束](constraints.md) → [需求](../../requirements.md) · [模块设计](../../design.md) · [模块约束](../../constraints.md) · [任务](../../tasks.md#medbox-inventory-internal-domain) · [验收](../../acceptance.md#medbox-inventory-internal-domain)。

本文件描述本包的现状、职责和实现方案。对应开发任务与验收集中在所属模块，局部补充通过上面的锚点进入。

## 规格与边界

当前领域包只有职责占位，下表是建议建模；类名、属性和聚合边界需随首个用例细化。

业务依据：[模块规格](../../requirements.md) INV-R01 至 INV-R04。

## 模型设计

| 模型或概念 | 职责 |
| --- | --- |
| StockAccount / StockItem | 库存对象、药品/仓位归属、数量单位。 |
| InventoryEntry | 补货、领用、盘点、修正等追加台账与业务来源。 |
| Quantity / Unit | 十进制定点数与不可忽略的计量单位。 |
| ThresholdPolicy | 阈值状态与待核实标记，不擅自变更医嘱。 |

## 不变量

本包应实现的业务不变量统一维护在 [所属模块需求](../../requirements.md)，约束适用见 [本包 constraints.md](constraints.md)。不在领域设计里另存一份可漂移的需求副本。

## 端口与依赖

- InventoryLedgerRepository：追加台账与按业务键读取原领用。
- StockProjectionRepository：并发安全余额读写。
- 库存对象/药品映射端口：实现前明确药品与仓位切换规则。

本包不依赖 Spring、MQTT 客户端、JDBC、应用层、具体基础设施或其他模块。数量使用 BigDecimal 和明确单位；涉及计划时间时另保留 IANA 时区。
