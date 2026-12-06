# AGENTS.md

個人財務管理 App（財務管家）: Expo 57 / React Native 0.86（New Architecture）/ TypeScript / Expo Router。UI 文案與文件以繁體中文（zh-TW）為主。

## 先跑這些（機械約束 > 散文）

```bash
npm install
npm run doctor          # 環境健檢（可加 -- --json）
npm run verify          # typecheck + invariants + unit tests
npm start               # Expo
```

| 指令 | 用途 |
|------|------|
| `npm run check` | `tsc` + `scripts/check-invariants.mjs` |
| `npm run test:unit` | 不含需本機 CSV 的 fixture |
| `npm test` | 全套 Jest（缺 `data/AndroMoney.csv` 時多數 fixture 會 skip） |
| `npm run test:csv` / `audit:records` / `analyze:*` | 依賴真實匯出 CSV（gitignore） |

畫面導覽見 **[docs/feature-map/README.md](docs/feature-map/README.md)**。不變式細節以 `scripts/check-invariants.mjs` 為準，不要只改這份文件。

## 產品不變式

- **唯讀審視**：帳在 AndroMoney 記；這裡只審視。禁止在 App 內改金額／專案；唯一允許的紀錄寫入是對帳（`isReconciled`）與匯入合併。
- Mutation 只經 `context/FinanceContext.tsx`；UI 不碰 `services/persistence`／`expo-sqlite`（由 invariants 檢查）。
- 商業邏輯在 `services/`（pure），畫面聚合在 `viewModels/`。**生產碼禁止 import `financeService`**（僅相容 re-export，給舊測試用）。日常：`csvImportService`、`recordTransform`、`aggregationService`、`merchantAggregate`、`projectLifecycle`、`expenseSpikeService`、`burdenService`、`core/attribution`、`androMoneyCsvExport`。
- 金額換匯：`convertAmountToTwd`／`EXCHANGE_RATES`。日期：`parseFormattedDate`／`normalizeDate`／`Date(y,m,d)`（禁止 `new Date('YYYY-…')`）。
- 分帳只看 `config.splitProjects` 專案折半（`services/core/attribution.ts`），不是付款帳戶。
- AI 助手只送彙總，不可送逐筆或備註；數字由 TypeScript 計算（見 feature-map／`services/ai/`）。

## 架構速覽

- 路由：`app/`（Expo Router）；隱藏 tab：`records`、`upload`、`merchant`、`assistant`。
- 儲存：SQLite `finance_records.db`（`createSQLiteRecordsRepository`）；`raw_json` 為來源，其餘欄位為索引。無 migration runner——新查詢欄位需自行遷移。
- `RawRecord` 保留 AndroMoney 中文欄名；正規化在 `services/core/recordIndex.ts`。
- 原生：`android/`／`ios/` gitignored；設定放 `plugins/*.js` + `expo-build-properties`。
- UI：`theme.ts` M3 tokens；圖表／Reanimated 用 hex。

## Testing

- Jest = Node + ts-jest；無 RN renderer——邏輯放 services／viewModels 再測。
- SQLite 測試注入 fake DB，不要開真的 `expo-sqlite`。
- 勿提交 `data/`、`credentials/`、`.env*.local`、`android/`、`ios/`。
