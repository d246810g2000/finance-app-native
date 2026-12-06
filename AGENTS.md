# AGENTS.md

個人財務管理 App（財務管家）: Expo 57 / React Native 0.86（New Architecture）/ TypeScript / Expo Router。UI 文案與文件以繁體中文（zh-TW）為主。

## 先跑這些（機械約束 > 散文）

```bash
npm install
npm run doctor          # 環境健檢（可加 -- --json）
npm run smoke           # verify + Feature Map／feature 共置／架構文件
npm start
```

| 指令 | 用途 |
|------|------|
| `npm run verify` | `tsc` + invariants + unit tests |
| `npm run test:unit` | 不含需本機 CSV 的 fixture |
| `npm run test:csv` / `audit:records` / `analyze:*` | 依賴 `data/AndroMoney.csv`（gitignore） |
| 裝置 UI 煙霧 | 可選：[maestro/README.md](maestro/README.md) |

## 導覽（開發者／agent 從這裡開始）

| 文件 | 用途 |
|------|------|
| **[docs/architecture.md](docs/architecture.md)** | **分層、路由樹、同名資料夾、新功能放哪**（先讀） |
| [docs/architecture-refactoring-spec.md](docs/architecture-refactoring-spec.md) | 分 Phase 重構規格（P0 資料正確性 → 效能 → VM → UI） |
| [docs/feature-map/README.md](docs/feature-map/README.md) | 使用者表面 → 怎麼進、成功長怎樣 |
| [docs/feature-map/services.md](docs/feature-map/services.md) | 該 `import` 哪個 service |
| [app/README.md](app/README.md) | 為何有 `app/travel/`、隱藏 Tab |
| [features/README.md](features/README.md) | Feature 包慣例 |
| [services/README.md](services/README.md) | 領域目錄一覽 |
| 驗證 skill | `.agents/skills/verify-app/` |
| AndroMoney 專案語意 | `.cursor/skills/andro-money-projects/` |

本 repo **優先** skill：`verify-app`、`andro-money-projects`、`vercel-react-native-skills`（見 `skills-lock.json` 僅保留 RN／寫作相關；本機 verify／andro 技能不在 lock 內）。

不變式以 `scripts/check-invariants.mjs` 為準。

## 產品不變式

- **唯讀審視**：帳在 AndroMoney；這裡只審視。禁止在 App 內改金額／專案。允許寫入：對帳、匯入合併、設定。
- Mutation 只經 `context/FinanceContext.tsx`；UI 不碰 persistence／sqlite。
- Context hooks：`useFinanceRecords`／`useFinanceSettings`／`useFinanceUI` 優先；`useFinance()` 僅在確實兩者都要時。財務聚合依賴 `ledgerEpoch` 或 `recordIndex`（對帳不遞增 `ledgerEpoch`）。
- **禁止** `import financeService`（檔案已移除）。用 `records/*`、`ledger/*`、`health/*`、`project/*`、`investment/*`、`merchant/*`、`core/*`。
- 金額：`convertAmountToTwd`。日期：`parseFormattedDate`／`Date(y,m,d)`（禁字串 `new Date('YYYY…')`）。
- 分帳／匯率新碼優先 `services/core/financialPolicy`（`splitFactor`／`resolveExpenseSplitFactor`／`resolveExchangeRate`；旅遊不折、投資股票看共享帳戶）。AI 助手只送彙總、不送逐筆。
- 未知幣別不可當 1:1；未知則排除加總。

## 架構速覽

```
app/           → URL／導航殼（薄 re-export）
features/      → 畫面＋該頁 viewModel（功能共置）
services/<d>/  → 純領域邏輯（health／ledger／records／…）
config/        → 靜態帳戶／匯率常數
types/         → 跨層型別
context/       → 唯一 mutation 閘道
components/    → 僅 ui／layout 跨 feature primitive
```

- 同名不是重複：`app/travel`（路由）≠ `features/travel`（UI）≠ `services/travel`（聚合）。詳見 architecture。
- v1 實機驗收：[docs/feature-map/launch-checklist.md](docs/feature-map/launch-checklist.md)
- 儲存：SQLite `finance_records.db`；`raw_json` 為來源。讀取優先 `RecordIndex`；寫入前 `sanitizeRawRecord`。
- 原生 `android/`／`ios/` gitignored；UI 用 `theme.ts` M3。

## Testing / hygiene

- Jest = Node + ts-jest；單元測**共置**於 `services|features|utils`；CSV fixture 在 `__tests__/fixtures/`。
- SQLite 測注入 fake DB。
- 勿提交 `data/`、`credentials/`、`.env*.local`、`android/`、`ios/`、`coverage/`。
