# Feature Map

使用者視角的畫面導覽（Lauren Tan：materialized memory）。給 agent／人類快速抵達正確表面，**少寫會過期的實作細節**。

**先讀分層契約**：[architecture.md](../architecture.md)（`app/` vs `features/` vs `services/`、為何有 `app/travel/`）。

驗證前先跑：`npm run doctor` → `npm run smoke`。

## 表面索引

| 表面 | 類型 | 怎麼進 | 成功長怎樣 | 細節 |
|------|------|--------|------------|------|
| 總覽 Dashboard | 可見 Tab | 底部「總覽」 | 本期收支／資產 KPI；可開帳戶明細 | [dashboard.md](./dashboard.md) |
| 預算 Budget | 可見 Tab | 底部「預算」 | 分類進度與固定支出合理 | [budget.md](./budget.md) |
| 健檢 Health | 可見 Tab | 底部「健檢」 | KPI／分數可解釋再下鑽；Sankey／洞察 | [health.md](./health.md) |
| 專案 Project | 可見 Tab | 底部「專案」 | 花費／生命週期／設定 | [project.md](./project.md) |
| 旅遊 Travel | 可見 Tab + Stack | Tab「旅遊」；點列進 `/travel/[name]` | 年度專案與日明細 | [travel.md](./travel.md) |
| 投資 Investment | 可見 Tab | 底部「投資」 | 持股／損益／時間線 | [investment.md](./investment.md) |
| 明細 Records | 隱藏 Tab | 漢堡 → 明細 | 日／週／月瀏覽；搜尋可過濾 | [records.md](./records.md) |
| 商家 Merchant | 隱藏 Tab | 漢堡 → 商家消費 | 商家／品項排行 | [merchant.md](./merchant.md) |
| 匯入 Upload | 隱藏 Tab | 漢堡 → 匯入 | CSV 完整快照同步成功 | [upload.md](./upload.md) |
| AI 助手 | 隱藏 Tab | 漢堡 → 助手 | 只依彙總、不洩漏逐筆 | [assistant.md](./assistant.md) |
| 搜尋 Search | Modal | 漢堡 → 搜尋 | 條件後進明細 | [search.md](./search.md) |
| 設定 Settings | Modal | 漢堡 → 設定 | 主題／通知等 | [settings.md](./settings.md) |
| 帳戶 Account | Modal | 總覽帳戶／漢堡對照 | 明細、顯示隱私、對照 | [account.md](./account.md) |
| 交易明細 Detail | Modal | 各頁下鑽 | 篩選後交易列表 | [detail.md](./detail.md) |
| 對帳 Reconciliation | Modal | 帳戶明細／漢堡 | 信用卡帳單期對帳 | [reconciliation.md](./reconciliation.md) |
| App 殼 Shell | 殼層 | 所有 Tab／漢堡 | chrome 與跨表面導覽 | [shell.md](./shell.md) |
| Services 地圖 | — | — | 該 import 哪個模組 | [services.md](./services.md) |
| 架構地圖 | — | — | 分層／路由／放碼位置 | [architecture.md](../architecture.md) |
| v1 上線驗收 | — | — | 實機 10 分鐘 checklist | [launch-checklist.md](./launch-checklist.md) |

## 路由類型（避免找錯資料夾）

| 類型 | `app/` 位置 | 實作 |
|------|-------------|------|
| 可見／隱藏 Tab | `app/(tabs)/<name>.tsx` | `features/<name>/` |
| Stack 全頁 | 例：`app/travel/[name].tsx` | `features/travel/TravelDetailRoute` |
| Modal（無獨立 URL） | **無** `app/` 檔 | `features/search`／`settings`／`account`／`detail`／`reconciliation` |

## 產品不變式（驗證時必守）

- **唯讀審視**：不在 App 內改金額／專案；修正回 AndroMoney 再匯出。
- 允許寫入：對帳標記（`isReconciled`）、匯入合併、設定（預算／帳戶對應／AI key）。
- 金額換匯走 `convertAmountToTwd`；日期走 `parseFormattedDate`／本地 `Date(y,m,d)`。
