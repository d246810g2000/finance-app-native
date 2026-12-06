# Services 模組地圖

生產碼請直連下列模組；**不要** `import` `financeService`（已移除）。

| 需求 | 模組 |
|------|------|
| CSV 讀檔／解析／匯入分析／合併 | `csvImportService` |
| AndroMoney CSV 序列化／分享 | `androMoneyCsvExport` |
| Raw → Transformed | `recordTransform` |
| 帳戶餘額／期間篩選／趨勢 | `aggregationService` |
| 商家／發票品項聚合 | `merchantAggregate` |
| 商家名稱抽取 | `merchantParse` |
| 專案生命週期 | `projectLifecycle` |
| 旅遊專案聚合 | `travelAggregate`（原 `shared`） |
| 異常消費／分類月均 | `expenseSpikeService` |
| 個人／共同負擔 | `burdenService` |
| 帳戶歸屬／分帳係數 | `core/attribution` |
| 金額／日期解析 | `core/parsing` |
| 預算狀態 | `budgetService` |
| 財務健檢型別／權重 | `financialHealthTypes` |
| 財務健檢口徑 | `financialHealthScope` |
| 財務健檢計算 | `financialHealthService`（仍 re-export 型別／口徑以相容） |
| 投資（持股／股價／估值） | `investment/*` |
| 持久化 | `persistence/*`（僅經 FinanceContext） |
| Feature UI | `features/*`（畫面共置；路由薄 re-export） |
| 交易明細模態 | `features/detail` |
| 帳戶明細／對應／設定 | `features/account` |
| App 設定 | `features/settings` |
| 正規化讀取模型 | `core/recordIndex`（`NormalizedRecord`／`RecordIndex`／`selectLedgerRecords`） |
| Raw 消毒／日期 | `core/rawRecord`（`sanitizeRawRecord`／`getRawRecordDate`） |
| 區間篩選 | `aggregationService.filterAndSortRecords`（可傳入既有 `recordIndex`） |
| SQLite 遷移 | `persistence/sqliteRecordsRepository`（`user_version`） |
