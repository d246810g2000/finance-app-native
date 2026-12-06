# Services 模組地圖

生產碼請直連下列模組；**不要** `import` `financeService`（已移除）。

| 需求 | 模組 |
|------|------|
| CSV 讀檔／解析／完整快照同步 | `records/csvImportService`（`syncSnapshotByUid`） |
| AndroMoney CSV 序列化／分享 | `records/androMoneyCsvExport` |
| Raw → Transformed | `records/recordTransform` |
| 稽核／同步 | `records/recordAuditService`、`records/recordSyncService` |
| 帳戶餘額／期間篩選／趨勢 | `ledger/aggregationService` |
| 月份支出帳本 | `ledger/monthExpenseLedger` |
| 收入／分帳口徑 | `ledger/incomeScope` |
| 異常消費／負擔 | `ledger/expenseSpikeService`、`ledger/burdenService` |
| 淨資產 | `ledger/netWorthService` |
| 商家／品項聚合／趨勢 | `merchant/*`（趨勢：`merchantTrendService`） |
| 專案定義／生命週期 | `project/*` |
| 旅遊專案聚合 | `travel/travelAggregate` |
| 帳戶顯示設定 | `account/accountConfigService` |
| 預算 | `budget/budgetService` |
| 財務目標／假設現金流 | `goals/*` |
| 對帳／信用卡結帳日 | `reconciliation/*` |
| 財務健檢（型別／口徑／聚合／Sankey／分數） | `health/*`（`financialHealthService` 仍 re-export 相容） |
| 健檢指標可解釋文案 | `health/metricExplain` |
| 投資（持股／股價／估值） | `investment/*` |
| 通知／小工具 | `platform/*` |
| 帳戶歸屬／金額日期／RecordIndex | `core/*` |
| 持久化 | `persistence/*`（僅經 FinanceContext） |
| AI 助手後端 | `ai/*` |
| Feature UI | `features/*`（畫面共置；路由薄 re-export） |
