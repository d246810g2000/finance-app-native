# AGENTS.md

個人財務管理 App（財務管家）: Expo 57 / React Native 0.86（New Architecture）/ TypeScript / Expo Router。UI 文案與文件以繁體中文（zh-TW）為主；新增使用者可見字串請維持繁體中文。

## Commands

```bash
npm install
npm start                                      # Expo dev server
npm run ios                                    # native dev build (or: npm run android)
npm test                                       # full Jest suite
npx jest __tests__/financeService.test.ts      # one file; add -t "name" for one test
npx tsc --noEmit                               # typecheck app code
```

- 沒有 ESLint / Prettier / typecheck script，也沒有 CI。不要自創 lint 指令；跟隨周圍檔案的格式。
- `data/AndroMoney.csv` 是 gitignored 的真實匯出檔，供 fixture 測試使用。缺少時多數 fixture suite 會 `describe.skip`，但 `__tests__/csvImportPath.test.ts` 會直接失敗。`npm run test:csv`、`npm run audit:records`、`npm run analyze:*`、`npm run benchmark:data` 都依賴它。
- `npm run build:apk`（`scripts/build-apk.sh`）會 `expo prebuild --clean`、只編 arm64-v8a + R8，輸出 `~/Desktop/finance-app.apk`，並自動建立 `credentials/` keystore（遺失後無法覆蓋安裝舊 APK）。單純改 JS 時不需要跑。
- 效能基準預設跳過；用 `npm run benchmark:data`（設定 `RUN_PERF_BENCHMARK=1`）。

## Architecture

- **產品定位：唯讀審視**。帳在 AndroMoney 記，匯出 CSV 後匯入這裡；App 的職責是審視收支、預算、健檢。不要新增「在 App 內改金額／改專案／批次編修帳務」的功能，修正一律回 AndroMoney 再做一次匯出。唯一允許的寫入是對帳標記（`isReconciled`）與匯入合併。
- `app/` 是 Expo Router 檔案路由。`app/_layout.tsx` 依序包 ThemeProvider → FinanceProvider → Stack；tab 在 `app/(tabs)/`。`records`、`upload`、`merchant`、`assistant` 是隱藏 tab，由漢堡選單／搜尋開啟。
- 全域紀錄與設定狀態、所有 mutation 都在 `context/FinanceContext.tsx`（`loadRecords`、`mergeRecords`、`updateRecords`、`deleteRecord`、`clearRecords`）。暫時性 UI 狀態在 `FinanceUIContext`。不要在 component 直接操作 persistence。
- 紀錄主要存在 SQLite `finance_records.db`（`createSQLiteRecordsRepository`）；舊 JSON `finance_records.json` 只遷移一次並保留為 fallback。寫入經 `persistenceQueue` 去抖 150ms，成功後才同步 Widget／通知（best-effort）。
- SQLite schema 只有 `CREATE TABLE IF NOT EXISTS`，沒有 migration runner。新增查詢欄位必須自行寫 migration；只增加 `raw_json` 內容則不需改 schema。`raw_json` 是資料來源，其餘欄位是索引用的衍生值。
- `RawRecord` 保留 AndroMoney 的中文欄名。`buildRecordIndex` / `normalizeRecord`（`services/core/recordIndex.ts`）是正規化衍生層（`amountTwd`、`monthKey`、merchant、transaction kind）。`parsedDate`、`postponedToPeriod` 不寫入儲存。
- 商業邏輯是 `services/` 的 pure functions，畫面用的聚合在 `viewModels/`。`financeService.ts` 是相容 facade／re-export；新功能優先使用專門模組（如 `aggregationService`、`budgetService`、`financialHealthService`）。
- 金額以原幣儲存，換算一律用 `convertAmountToTwd` / `EXCHANGE_RATES`（`constants.ts`），不要直接 `parseFloat`。
- 日期是本地日期。用 `parseFormattedDate` / `normalizeDate`；`new Date('YYYY-MM-DD')` 在 Hermes／時區下不可靠。
- 分帳只看專案：只有 `config.splitProjects` 內的專案折半（`services/core/attribution.ts`）。付款帳戶不會觸發分帳，README 的「共享帳戶分帳」描述已過時。
- 專案歸屬規則在 `services/projectDefinitions.ts`；各專案有採用日 `services/projectAdoptionDates.ts`。不得建議修改「採用日之前」的交易專案。背景見 `docs/project-definitions.md`、`docs/record-tuning-guide.md`。
- CSV 匯入／匯出在 `financeService.ts` 與 `androMoneyCsvExport.ts`。Big5 用 `TextDecoder('big5')` 解碼；專案沒有 `iconv-lite`，README 該處過時。
- AI 助手在 `services/ai/`：`aiContext.ts` 產生聚合上下文（純函式）、`aiClient.ts` 呼叫 Groq、`assistantService.ts` 組提示；畫面是隱藏 tab `app/(tabs)/assistant.tsx`。只送彙總（月度、分類、常用商家、帳戶、投資成本、資料品質），**不可送逐筆交易或備註**。數字一律由 TypeScript 計算，LLM 只能引用 context 內的值。金鑰放 `.env.local` 的 `EXPO_PUBLIC_GROQ_API_KEY`（已 gitignore），也可在 App 內設定；預設模型 `openai/gpt-oss-120b`。免費方案的 input tokens／分鐘很小（Qwen 7000），`aiContext.ts` 用 `buildPromptContext` 的 `full`／`compact`／`minimal` profile 裁切 prompt，`askAssistant` 收到 `too-large` 會自動用 `minimal` 重試一次；新增模型請在 `AI_MODEL_OPTIONS` 標上限額與 profile。

## Testing

- Jest 以 Node + ts-jest 執行；`react-native` 映射到 `react-native-web`，`expo-file-system/legacy`、`expo-sharing` 使用 `__mocks__/`。沒有 RN renderer，不要新增 component render 測試；把邏輯抽到 services/viewModels 再測。
- SQLite 測試注入 fake database，不要在 Node 測試開啟真的 `expo-sqlite`。
- 分析型 fixture 測試會把報告寫進 `data/`（gitignored）。`services/budgetService.test.ts` 也會被 Jest 收集。

## UI / native

- UI 用 `theme.ts` 的 M3 tokens（透過 `useAppTheme()`），避免硬編色。`#2563EB` 是 primary seed；綠／紅固定代表損益。圖表與 Reanimated 樣式必須用 hex 字串。說明見 `docs/design-system-m3.md`。
- `android/`、`ios/` 是 prebuild 產生且 gitignored。不要手改；原生設定放在 `plugins/*.js`（在 `app.json` 註冊）與 `expo-build-properties`。
- Widget 與常駐預算是 Android 專屬，Expo Go 內停用；需 `npm run android` 或 APK 驗證。

## Repo hygiene

- 絕不提交 `data/`（真實消費紀錄）、`credentials/`（簽名金鑰）、`android/`、`ios/`。`.env*.local`（含 `EXPO_PUBLIC_GROQ_API_KEY`）也不可提交；`EXPO_PUBLIC_*` 會內嵌進 bundle，分享 APK 前應輪替金鑰。
- README 部分過時（tab 清單、SQLite 儲存方式）；以程式碼與設定為準。
