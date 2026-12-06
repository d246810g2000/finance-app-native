# Feature Map

使用者視角的畫面導覽（Lauren Tan：materialized memory）。給 agent／人類快速抵達正確表面，**少寫會過期的實作細節**。

驗證前先跑：`npm run doctor` → `npm run smoke`。

| 表面 | 怎麼進 | 成功長怎樣 | 細節 |
|------|--------|------------|------|
| 總覽 Dashboard | 底部 Tab「總覽」 | 看到本期收支／資產 KPI；可開帳戶明細 | [dashboard.md](./dashboard.md) |
| 明細 Records | 漢堡選單 → 明細（隱藏 tab） | 依日／週／月瀏覽；搜尋可過濾 | [records.md](./records.md) |
| 商家 Merchant | 漢堡選單 → 商家消費 | 商家／品項花費排行 | [merchant.md](./merchant.md) |
| 搜尋 Search | 漢堡選單 → 搜尋 | 條件過濾後進明細 | [search.md](./search.md) |
| 匯入 Upload | 漢堡選單 → 匯入 | 選 AndroMoney CSV 後合併成功 | [upload.md](./upload.md) |
| 財務健檢 Health | Tab「健檢」 | KPI／Sankey／洞察可點進明細 | [health.md](./health.md) |
| 預算 Budget | Tab「預算」 | 分類進度與固定支出合理 | [budget.md](./budget.md) |
| 投資 Investment | Tab「投資」 | 持股／損益／時間線可讀 | [investment.md](./investment.md) |
| 專案 Project | Tab「專案」 | 專案花費／生命週期／設定 | [project.md](./project.md) |
| 對帳 Reconciliation | 帳戶明細／漢堡選單 | 信用卡帳單期對帳 | [reconciliation.md](./reconciliation.md) |
| 旅遊 Travel | Tab「旅遊」 | 年度旅遊專案與日明細 | [travel.md](./travel.md) |
| AI 助手 | 漢堡選單 → 助手 | 只依彙總回答，不洩漏逐筆 | [assistant.md](./assistant.md) |
| App 殼 Shell | 所有 Tab／漢堡選單 | Tab chrome 與跨表面導覽 | [shell.md](./shell.md) |
| Services 地圖 | — | 該 import 哪個模組 | [services.md](./services.md) |
| v1 上線驗收 | — | 實機 10 分鐘 checklist | [launch-checklist.md](./launch-checklist.md) |

## 產品不變式（驗證時必守）

- **唯讀審視**：不在 App 內改金額／專案；修正回 AndroMoney 再匯出。
- 允許寫入：對帳標記（`isReconciled`）、匯入合併、設定（預算／帳戶對應／AI key）。
- 金額換匯走 `convertAmountToTwd`；日期走 `parseFormattedDate`／本地 `Date(y,m,d)`。
