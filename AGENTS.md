# AGENTS.md

個人財務管理 App（財務管家）: Expo 57 / React Native 0.86（New Architecture）/ TypeScript / Expo Router。UI 文案與文件以繁體中文（zh-TW）為主。

## 先跑這些（機械約束 > 散文）

```bash
npm install
npm run doctor          # 環境健檢（可加 -- --json）
npm run smoke           # verify + Feature Map／feature 共置
npm start
```

| 指令 | 用途 |
|------|------|
| `npm run verify` | `tsc` + invariants + unit tests |
| `npm run test:unit` | 不含需本機 CSV 的 fixture |
| `npm run test:csv` / `audit:records` / `analyze:*` | 依賴 `data/AndroMoney.csv`（gitignore） |
| 裝置 UI 煙霧 | 可選：[maestro/README.md](maestro/README.md) |

導覽：[docs/feature-map/README.md](docs/feature-map/README.md) · 模組：[docs/feature-map/services.md](docs/feature-map/services.md) · 驗證 skill：`.agents/skills/verify-app/`

不變式以 `scripts/check-invariants.mjs` 為準。

## 產品不變式

- **唯讀審視**：帳在 AndroMoney；這裡只審視。禁止在 App 內改金額／專案。允許寫入：對帳、匯入合併、設定。
- Mutation 只經 `context/FinanceContext.tsx`；UI 不碰 persistence／sqlite。
- **禁止** `import financeService`（檔案已移除）。用 `csvImportService`、`recordTransform`、`aggregationService`、`merchantAggregate`、`projectLifecycle`、`expenseSpikeService`、`burdenService`、`core/attribution`、`androMoneyCsvExport`。
- 金額：`convertAmountToTwd`。日期：`parseFormattedDate`／`Date(y,m,d)`（禁字串 `new Date('YYYY…')`）。
- 分帳只看 `config.splitProjects`。AI 助手只送彙總、不送逐筆。

## 架構速覽

- 路由 `app/` 保持**薄**；功能共置在 `features/<name>/`（含 `dashboard`／`records`／`budget`／`detail`／`account`／`settings` 等）。新功能優先同形；`components/ui`／`layout` 僅放跨 feature 共用 primitive。
- v1 實機驗收：[docs/feature-map/launch-checklist.md](docs/feature-map/launch-checklist.md)
- 商業邏輯 `services/`（pure）；跨 feature 的畫面聚合可留 `viewModels/`，feature 專用聚合放 `features/*/`.
- 儲存：SQLite `finance_records.db`；`raw_json` 為來源。讀取聚合優先 `RecordIndex`；寫入前 `sanitizeRawRecord`。schema 以 `user_version` 遷移（見 `sqliteRecordsRepository`）。
- 原生 `android/`／`ios/` gitignored；UI 用 `theme.ts` M3。

## Testing / hygiene

- Jest = Node + ts-jest；邏輯測 services／viewModels／features。SQLite 測注入 fake DB。
- 勿提交 `data/`、`credentials/`、`.env*.local`、`android/`、`ios/`。
