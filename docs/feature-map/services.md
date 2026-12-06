# Services 模組地圖

生產碼請直連下列模組；**不要** `import` `financeService`（僅相容 re-export）。

| 需求 | 模組 |
|------|------|
| CSV 讀檔／解析／匯入分析／合併 | `csvImportService` |
| AndroMoney CSV 序列化／分享 | `androMoneyCsvExport` |
| Raw → Transformed | `recordTransform` |
| 帳戶餘額／期間篩選／趨勢 | `aggregationService` |
| 商家／發票品項聚合 | `merchantAggregate` |
| 商家名稱抽取 | `merchantParse` |
| 專案生命週期 | `projectLifecycle` |
| 異常消費／分類月均 | `expenseSpikeService` |
| 個人／共同負擔 | `burdenService` |
| 帳戶歸屬／分帳係數 | `core/attribution` |
| 金額／日期解析 | `core/parsing` |
| 預算狀態 | `budgetService` |
| 財務健檢 | `financialHealthService` |
| 持久化 | `persistence/*`（僅經 FinanceContext） |
| Feature UI | `features/upload`、`health`、`investment`、`project`、`reconciliation`、`search`、`travel` |
| 帳戶明細 ledger | `viewModels/accountDetailViewModel` |
