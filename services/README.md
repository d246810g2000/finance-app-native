# `services/` — 領域服務

純邏輯、無 UI。根層不應再有散落的 `.ts`；一律 `services/<domain>/`。

## 目錄 → 職責

| 目錄 | 職責 |
|------|------|
| `core/` | RecordIndex、raw 消毒、金額日期、歸屬；匯率／分帳請走 `financialPolicy` |
| `persistence/` | SQLite／JSON（**僅** FinanceContext） |
| `records/` | CSV 匯入、transform、稽核、同步、匯出 |
| `ledger/` | 帳戶聚合、月份帳本、收入口徑、淨資產、異常／負擔 |
| `health/` | 健檢分數、Sankey、口徑、資料品質、代墊 |
| `investment/` | 持股、股價、估值、時間線 |
| `project/` | 專案定義、生命週期 |
| `travel/` | 旅遊專案聚合 |
| `merchant/` | 商家／品項 |
| `budget/` | 預算 |
| `goals/` | 財務目標 prefs、進度、六個月假設現金流 |
| `reconciliation/` | 對帳、信用卡設定 |
| `account/` | 帳戶顯示／對照 |
| `platform/` | 通知、Widget |
| `ai/` | 助手後端（只送彙總） |

查「該 import 哪支檔」→ [docs/feature-map/services.md](../docs/feature-map/services.md)。  
分層全貌 → [docs/architecture.md](../docs/architecture.md)。
