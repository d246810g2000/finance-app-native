# Finance App Architecture Refactoring Spec

> 給開發者／AI Coding Agent 的**可執行規格**。  
> 合併 Gemini 架構建議中約 70% 合理項、本 repo 現況審視、以及比「檔案拆分」更優先的資料正確性問題。  
> **一次只做一個 Phase（或 Phase 內單一工作項）**；每項完成須通過該項驗收條件 + `npm run smoke`（資料項可再加專屬單元測）。

相關現況契約：[architecture.md](./architecture.md)、[feature-map/](./feature-map/)、[AGENTS.md](../AGENTS.md)。

---

## 0. 執行契約（Agent 必讀）

### 0.1 明確禁止

| # | 禁止 | 理由 |
|---|------|------|
| 1 | 為拆 Context 導入 Zustand／Redux／Jotai 等新狀態框架 | 已有 `FinanceRecords`／`FinanceSettings`／`FinanceUI` 三層；問題是訂閱粒度與寫入副作用，不是缺 library |
| 2 | 把 `incomeScope`、`expenseAccounting`、`cashFlowClassification`、health 合成巨型 Service | 業務意義不同；應抽**唯一分帳／匯率 Policy**，由各域呼叫 |
| 3 | 全面把 Modal 改成 Expo Router Stack | 只改「接近完整功能頁」的表面；短暫設定／搜尋保留 Modal |
| 4 | 為形式替每個 feature 加空殼 ViewModel | 只抽**有聚合／篩選／排序／可單測**的頁面邏輯 |
| 5 | 合併六份模組 README／整併全部 feature-map | 各自責任對 Agent 友善；只清重複敘述，不塞進單一巨檔 |
| 6 | 一次跨 Phase 大改後再驗證 | 每項獨立 PR／commit 粒度；失敗可回滾 |

### 0.2 已完成、勿重複重構

以下視為**已達標**，除非驗收回歸失敗，否則不要再開工：

- Context 初拆：`FinanceProvider` → Records／Settings／UI（見 `context/FinanceContext.tsx`、`FinanceUIContext.tsx`）
- 部分畫面已用 `useFinanceRecords()`（如帳戶明細、投資）
- Tab：可見 6 + 隱藏 4；`freezeOnBlur`／`lazy`／`href: null` 已設（`features/shell/TabLayout.tsx`）
- 健檢已部分共用 ledger：`financialHealthScope.ts` → `countExpenses`、`incomeRule`／`splitFactor`
- Domain types 已拆：`types/{records,account,budget,ledger,chart}.ts` + barrel
- 大服務已部分拆：`aiContext*`、`financialHealth*`、`stockTrade*`、`recordAudit*`
- Feature 共置、feature-map、smoke／invariants 機械約束已就位

### 0.3 建議執行方式

1. 讀本檔對應 Phase 與「現況錨點」段落。  
2. 寫／改**失敗先寫**的回歸測試（能單測的優先）。  
3. 最小改動通過驗收。  
4. `npm run doctor`（若環境相關）+ `npm run smoke`。  
5. 更新本檔該項狀態為 ✅（或在 PR 註明），再進下一項。

---

## Phase 1：資料與財務正確性（P0 · 最高優先）

目標：帳不算錯、資料不幽靈復現、寫入失敗使用者看得到。

### 1.1 SQLite ↔ JSON 遷移與「完全取代」一致性

**問題（現況錨點）**

- `services/persistence/sqliteRecordsRepository.ts`
  - `migrateLegacyRecords`：metadata key `legacy_records_migrated` 控制是否從 legacy JSON 灌入。
  - `clear()`：**會刪除** `legacy_records_migrated`。
  - `load()` 在 SQLite 失敗時 fallback `legacyRepository.load()`。
- 若使用者清空／完全取代後 marker 消失，而舊 JSON 仍在，下次 `load()` 可能把歷史列重新灌回。

**作法**

1. 定義遷移狀態機：`not_migrated` → `migrated` →（可選）`legacy_cleared`；**清空 SQLite 不得自動重灌 legacy**。  
2. `clear()`／`syncDelete` 完全取代成功後：保留「已遷移」標記，或同時 `legacyRepository.clear()`／改名備份後再清。  
3. SQLite 讀取失敗時的 JSON fallback 必須有明確條件（例如僅當 SQLite 尚無任何 records **且**尚未標記 migrated），並對 UI 暴露警告。  
4. 補整合測：遷移一次 → clear／完全取代 → 再開 load → **不得**再出現已刪列。

**驗收**

- [x] 單元／repository 測覆蓋：遷移一次、clear 後不再 migrate、syncDelete 後不再出現 JSON-only 幽靈列。  
- [ ] 手動／腳本：匯入 → 完全取代較小 CSV → 殺 App 重開 → 筆數與 CSV 一致。  
- [x] 不破壞既有 `sqliteRecordsRepository.test.ts` 的 sanitize／index 行為。

---

### 1.2 外幣匯率缺失處理

**問題（現況錨點）**

- `services/core/parsing.ts`：`getExchangeRate` 對未知幣別 `return rate ?? 1`。  
- 未支援幣別被當成 1:1 換算成 TWD，資產／支出會錯。

**作法**

1. 區分：`TWD`／空白 → 1；已知幣別 → 表內匯率；**未知 → 不可靜默當 1**。  
2. API 建議：`getExchangeRate` 回傳 `{ rate, known: boolean }` 或拋／回傳 `null`，由呼叫端決定。  
3. `convertAmountToTwd`：未知幣別時記錄 finding／計入 `unknownCurrency` 集合；顯示層標示「匯率缺失」，聚合可選擇排除或用 last-known（產品決策寫進測與註解）。  
4. 預設產品決策（可在實作 PR 微調，但須單一決策）：**未知幣別不納入金額加總，並在匯入報告／健檢／帳戶明細露出警告**。  
5. 掃過直接讀 `EXCHANGE_RATES[c]` 的路徑（merchant、fixtures 等），改走同一 Policy。

**驗收**

- [x] `parsing` 單元測：TWD、USD（表內）、`XYZ`（未知）行為符合決策。  
- [x] 無第二套「找不到就乘 1」的旁路（金額路徑改走 `resolveExchangeRate`／`convertAmountToTwd`）。  
- [x] 匯入報告／Upload UI 顯示未知幣別警告。

---

### 1.3 CSV 多行備註解析

**問題（現況錨點）**

- `services/records/csvImportService.ts` → `parseCsvData`：先 `csvText.split(/\r?\n/)`，再逐行 `parseCsvLine`。  
- 備註欄若含引號內換行，會被拆成多「列」，破壞後續欄位對齊。

**作法**

1. 改為**狀態機／掃一遍**的 CSV record 分割：僅在引號外換行才切列。  
2. 保留現有 header 列假設（AndroMoney：第 0 行 meta、第 1 行表頭——以現有測與真實 CSV 為準，勿臆測改版）。  
3. 回歸測：備註含 `\n` 且被雙引號包住的 fixture；欄位數與 id 穩定。

**驗收**

- [x] 含換行備註的 fixture 解析列數正確、備註內容完整保留換行。  
- [x] 既有 `csvImportPath.test.ts`／fixture CSV 測全過。  
- [x] 匯入後 `uid`／`Id` 對齊不受影響。

---

### 1.4 唯一分帳規則（Financial Policy · 分帳子集）

**問題（現況錨點）**

- `services/ledger/incomeScope.ts` → `splitFactor(project, splitProjects, account)`：旅遊不折半、投資股票依共享帳戶折半。  
- `services/core/attribution.ts` → `resolveExpenseSplitFactor`：**較簡化**，忽略旅遊例外與投資股票帳戶例外。  
- 兩套並存會造成「同專案不同畫面口徑」風險。

**作法**

1. 以 `splitFactor` 為**唯一實作**（或抽到 `services/core/financialPolicy.ts`／`accountingRules.ts` 再由 ledger／attribution re-export）。  
2. `resolveExpenseSplitFactor` 改為薄包裝，簽名可暫留以減破壞，但必須委派同一實作（含 account 參數）。  
3. **不要**合併 `expenseAccounting`、`cashFlowClassification`、health dashboard。  
4. 對照測：旅遊專案、`投資股票`+共享帳戶、一般 `splitProjects`、空專案。

**驗收**

- [x] 兩入口對同一組 `(project, account, splitProjects)` 永遠同值。  
- [x] `incomeScope.test.ts` + attribution／CSV fixture 分帳測一致。  
- [x] `AGENTS.md` 註明：分帳只准走 Policy，禁止新開旁路。

---

### 1.5 FinanceContext 寫入流程（mergeRecords 副作用）

**問題（現況錨點）**

- `context/FinanceContext.tsx` → `mergeRecords`：在 `setRecords` updater 內呼叫 `upsertRecordsById` **並** `enqueueSave`，再同步 `return result`。  
- Updater 應盡量純；在 Strict Mode／並發更新下，副作用進 updater 有重複寫入或難以推理的風險。

**作法**

1. 將 merge 計算移出 updater：先算 `next`／stats，再 `setRecords(next)`，再 `enqueueSave(next, true)`（或經單一 `commitRecords(next, { immediate })`）。  
2. `updateRecords`／`loadRecords`／`clearRecords` 對齊同一 commit 路徑。  
3. 保持對外 API 不變（Upload 仍同步拿到 `UpsertResult`）。  
4. 補測：mock persistence queue，確認一次 merge **恰好一次** enqueue（非雙重）。

**驗收**

- [x] Updater 內無 I/O／enqueue。  
- [x] 匯入合併統計與寫入內容一致（API 不變）。  
- [x] `npm run smoke` 通過。（queue 呼叫次數專測可於 Phase 2／5 補強）

---

### 1.6 設定儲存錯誤必須回報 UI

**問題（現況錨點）**

- `services/budget/budgetService.ts`：`saveBudgets`／`saveBudgetConfig` 的 `catch` 只 `console.error`，仍 `resolve`。  
- UI（如 `BudgetScreen`）`await saveBudgets` 後以為成功。

**作法**

1. 儲存失敗應 `throw`（或回傳 `Result`），Context 包裝後設 `persistenceError`／Alert（可重用 `showPersistenceIssueAlert`）。  
2. 同樣檢查：`accountConfigService`、`creditCardSettingsService` 等設定寫入。  
3. Budget／Settings UI：失敗時不樂觀保留「已儲存」文案；可選擇 rollback 或標髒。

**驗收**

- [x] 儲存失敗會 `throw` + `showPersistenceIssueAlert`；成功才更新 Context state。  
- [x] 成功路徑行為不變。  
- [x] budget／帳戶對應／排除帳戶／信用卡設定皆走同一模式。

---

## Phase 2：狀態與效能（高優先）

目標：對帳勾選不拖垮資產／投資／月支重算；訂閱更精確。

### 2.1 對帳狀態與交易資料更新分離

**問題**

- `isReconciled` 住在 `RawRecord`；`updateRecords` 換整份 `records` → 重建 `recordIndex`、`transformedRecords` → 所有 Records Context 訂閱者更新。  
- 產品上對帳不應影響餘額／損益／月支出（`ReconciliationModal` 註解已認知餘額無關，但 Context 層仍全量衍生）。

**作法（擇一，建議先 A）**

- **A（較小）**：`recordIndex`／金額衍生忽略 `isReconciled` 變更——例如 reconciliation map 獨立 state（`RecordId → boolean`），persist 時再 embed／或旁路表；`buildRecordIndex` 輸入不含對帳欄。  
- **B**：SQLite 增量更新對帳欄 + 記憶體 patch，不重建整棵 index（需配合 2.3）。

**驗收**

- [x] `ledgerEpoch` 閘住 `recordIndex`／`transformedRecords`；Dashboard／Investment memo 依賴 epoch。  
- [x] 對帳仍寫入 `isReconciled`（增量 patch 或併入 pending save）；重開可還原。  
- [x] 未引入新狀態管理框架。

---

### 2.2 精確訂閱／減少 `useFinance()`

**作法**

1. 盤點仍用 `useFinance()` 的畫面，能拆則改 `useFinanceRecords`／`useFinanceSettings`／`useFinanceUI`。  
2. 必要時加窄 selector hook（例：`useBudgetConfig()`），仍建在現有 Context 上。  
3. 禁止為「完美訂閱」重寫導航樹。

**驗收**

- [x] Upload／Hamburger／Reconciliation／CreditCard 改為拆 hook。  
- [x] `AGENTS.md` 註明 hook 用途與 `ledgerEpoch`。

---

### 2.3 RecordIndex／SQLite 寫入成本

**作法**

1. 對帳或小 patch：避免 `DELETE FROM records` 全表重寫（今日 `save()` 全刪再建）。  
2. 至少支援「依 id patch `raw_json`／欄位」路徑給 `isReconciled`。  
3. 全量 save 保留給匯入合併。

**驗收**

- [x] `patchReconciled` 測：無 `DELETE FROM records`。  
- [x] 匯入全量路徑仍正確；與 pending save 經同一 persistence 序列。

---

### 2.4 效能基準

**作法**

- 擴充／固定 `__tests__/performanceBenchmark.test.ts`（或旁路）記錄：index 建立、對帳 patch、月聚合。  
- 門檻以相對回歸為主（CI 可先 warn）。

**驗收**

- [x] `ledgerEpoch.behavior.test.ts` 預設會跑；完整 CSV 基準仍用 `RUN_PERF_BENCHMARK=1`。

---

## Phase 3：Domain 與 ViewModel（中高優先）

### 3.1 Financial Policy 模組（匯率＋分帳＋共用入口）

延續 1.2／1.4：正式模組（建議 `services/core/financialPolicy.ts` 或 `services/ledger/accountingPolicy.ts`）匯出：

- 匯率解析  
- `splitFactor`  
- （可選）「是否計入支出／所得」的**薄**委派，但不吞掉 expense／cashflow 專檔  

**驗收**：新碼不得直接讀 `EXCHANGE_RATES` 做金額換算（invariants 可加 grep）。

---

### 3.2 Project ViewModel

**現況**：`features/project/ProjectScreen.tsx`（~600+ 行）內有大型 `useMemo` 聚合。

**作法**

```
features/project/
  ProjectScreen.tsx          # 薄：綁定 UI
  projectViewModel.ts        # buildProjectViewModel(...)
  projectViewModel.test.ts
  components/
```

純計算若跨頁再下沉 `services/project/`；僅本頁則留 feature。

**驗收**：不開 RN 即可測篩選／排序／總支出；Screen 明顯變薄。

---

### 3.3 Upload／Budget／Records ViewModel（按痛點）

| 項 | 條件 |
|----|------|
| UploadSection → hook／viewModel | 匯入流程狀態機、編碼、報告組裝可測 |
| Budget | 若 Screen 仍混計算再抽 |
| Records | 日曆／列表聚合可測再抽 |

**驗收**：各有至少一個行為測；無空殼檔。

---

### 3.4 HuiQian → Service

投資畫面內會錢計算抽到 `services/investment/`（或既有投資域），UI 只渲染。

**驗收**：計算單測；Screen／Section 不再含核心公式。

---

### 3.5 AI Context Builders（依領域）

**現況**：已有 `aiContextTypes`／`Builders`／`Prompt`；`buildAssistantContext` 仍偏胖。

**目標結構**（避免過度碎檔）：

```
services/ai/
  aiContext.ts                 # 編排
  aiContextTypes.ts
  context-builders/
    monthlySummary.ts
    accountSummary.ts
    budgetSummary.ts
    investmentSummary.ts
    healthSummary.ts
```

**驗收**：編排檔可讀；仍只送彙總不送逐筆；既有 assistant 測／行為不變。

---

## Phase 4：導航與 UI 架構（中優先）

### 4.1 選擇性 Modal → Stack

| 表面 | 決策 |
|------|------|
| AccountDetail | **可**改 Stack 全頁（資產／卡／投資，近獨立功能） |
| Reconciliation | **可**改 Stack（篩選、卡群組、清單完整） |
| Settings | **保留 Modal** |
| Search | **保留 Modal** |
| DetailModalHost | **保留**；它是各頁 `useDetailModal` 局部 host，不是全域巨 Modal |

**驗收**：改動的路由有 feature-map 更新；返回棧正確；未改表面行為不變。

---

### 4.2 UI 瘦身（非業務正確性）

優先序：

1. `HamburgerMenu`（入口過多）→ 清單設定化／子元件  
2. `AccountDetailModal`／改 Stack 後的 Screen → 區塊拆 components + 既有 viewModel  
3. Reconciliation／Search UI 拆分（視閱讀成本）  
4. 日期控制：共用**解析／約束**，不強行統一所有滾輪／日曆 UI  

**驗收**：單檔責任清晰；無行為回歸；不為拆而拆到難導航。

---

## Phase 5：工程品質（持續）

### 5.1 測試

- FinanceContext 整合測（merge／update／設定失敗）  
- 財務計算 regression（分帳、匯率、健檢 vs dashboard 口徑抽樣）  
- Gesture hook 測：排在資料測之後  

### 5.2 `withBudgetWidget.js` 模板外提

**現況**：`plugins/withBudgetWidget.js` ~796 行；`plugins/templates/` 僅有 SharedPreferences Kotlin。

**目標**

```
plugins/
  withBudgetWidget.js          # 讀模板、寫資源、改 Manifest、註冊 Module
  templates/
    budget-widget/
      layout/...
      drawable/...
      xml/...
      kotlin/...
```

**驗收**：JS plugin 不再內嵌大段 XML；prebuild 產生資源與現況等效。

### 5.3 Assets

- 已調整尺寸：`icon`／`adaptive-icon` 1024×1024、`splash-icon` 1284×2778、`favicon` 48×48。
- 圖稿仍同源縮放；若要品牌差異化，再換正式設計稿即可。  

### 5.4 文件

- **不**合併模組 README／feature-map。  
- 確保每份唯一責任、刪重複架構規則（重複處改指向 `architecture.md`）。  
- Migration script：已移至 `scripts/migrations/`。  
- reconciliation 轉發檔：目前無多餘 shim（`services/reconciliation/index.ts` 為正式 barrel）。

---

## Phase 6：投資可信度（P6）

投資頁的持股成本、報價與歷史資產需可追溯。先修資料正確性，再處理估值口徑；不要新增交易寫入或第二套持倉狀態。

### 6.1 Investment Lot & FIFO Accuracy（✅）

- 交易身分：`ownership ¦ account ¦ symbol`；無代號才用正規化名稱 fallback，避免 `0050` 與「元大台灣50」被拆成兩檔。
- FIFO 排序：日期 → 時間 → 原始紀錄順序 → 備註行號。
- 賣出消耗 lot 剩餘成本 `matchedCost`；已實現損益 = `saleProceeds - matchedCost`。
- 備註成本價僅作核對；差異超過 `amountTolerance` 進 `qualityIssues`。
- 超額賣出／缺買進批次 → `unmatched_sell`，不丟棄剩餘股數、不臆造成本。
- 個人／共享／帳戶各自獨立 lot book。
- 檔案：`stockTradeTypes.ts`、`stockTradeService.ts`、`portfolioService.ts`。

**驗收**：跨批次 FIFO（200@200＋100@260 賣 250@220）、代號／名稱混用、同日時間排序、超額賣出、個人／共享分離測試通過。

### 6.2 Quote Data Quality（✅）

- 每檔報價記錄 `lastAttemptAt`／`lastSuccessAt`／`lastQuoteDate`／`lastError`／`failureCount`；只重試缺價、失敗或今天尚未嘗試的股票。
- `getQuoteFreshness()`／`summarizeQuoteFreshness()` 區分缺價、過期（預設 10 天）與同步失敗；健康頁淨資產同步標示過期檔數。
- 今日損益只採 `movers` 實際使用的報價日期，`dayValuedFrom`／`dayPnlMixedDates` 可判斷是否混用不同交易日。
- 今日損益報酬率以「昨收 × 昨收持股」為分母，缺價或不具 mover 的持股不列入。
- UI 資料狀態顯示「報價過期／同步失敗」，並可查看明細。

### 6.3 Historical Month-End Valuation（✅）

- 歷史資產曲線用「當時持股 × 當時月底前最後收盤」，非最新價回推。
- 先排除超過 `throughDate` 的交易，再算持倉；最後一個月以 `throughDate` 為報價上限。
- 無歷史報價時，舊月份退回該月最後成交價，僅最後一個月可用最新報價。

### 6.4 Unified Market Value（✅）

- `CurrentHolding` 拆出 `pricedMarketValue`／`pricedCost`／`unpricedCost`／`unpricedShares`／`valuation`／`fullyPriced`。
- 總市值一律為 `pricedMarketValue + unpricedCost`；缺價持股以成本計並在首頁卡與庫存表標示。
- 未實現損益與報酬率只使用有報價的股數；首頁、庫存分析、健檢淨資產共用同一口徑。

### 6.5 Portfolio Return（✅）

- `computePortfolioPeriodReturn()` 以 Modified Dietz 計算區間報酬；期末日超過今天時以今天截斷。
- 買入視為投入、賣出與股息視為提領；股息因此計入報酬但不膨脹期初分母。
- 期初／期末皆以當日或之前最後收盤估值；缺價持股以成本計，回報 `unpricedStartCost`／`unpricedEndCost`。
- UI 於「資產累積」圖下方顯示期間報酬與淨投入，與已實現／未實現損益分開。

### 6.6 Corporate Actions & Fees（✅）

- 股息以實際入帳 `amount` 計損益，`expectedAmount` 保留備註預期（股數 × 每股股利）；不再因扣繳／匯費差異丢掉整筆股息。
- 差異超過 5%（且 >100 元）列入 `dividend_amount_mismatch`，股息仍全額計入。
- `公司配股` 備註可解析時建立 `corporateAction` 零成本批次並調整持股；無法解析才留在待複核。
- 分割／減資／增資需要比例或現金對價，備註無法可靠推得，一律列 `unsupported_corporate_action`，不建立零成本批次。
- 獨立 `理財投資/手續費` 紀錄依「同日 + 備註（或名稱/股數指紋）」配對交易；多行按成交金額分攤。
- 單行費用備註可配對到多標的成交紀錄中的單一標的；每行指紋必須唯一，否則視為未配對。
- 買進手續費計入批次成本；賣出手續費自分攤股數價金扣除；區間報酬把手續費視為現金流出。
- 未配對費用不丟棄，保留在 `fees`（`matchedTradeIds` 為空）。

---

## 工作項狀態看板（實作時更新）

| ID | Phase | 項 | 狀態 |
|----|-------|----|------|
| P1.1 | 1 | SQLite／JSON 遷移一致性 | ✅ |
| P1.2 | 1 | 外幣匯率缺失 | ✅ |
| P1.3 | 1 | CSV 多行備註 | ✅ |
| P1.4 | 1 | 唯一分帳規則 | ✅ |
| P1.5 | 1 | mergeRecords 寫入流程 | ✅ |
| P1.6 | 1 | 設定儲存錯誤回報 | ✅ |
| P2.1 | 2 | 對帳與 records 衍生分離 | ✅ |
| P2.2 | 2 | 精確 Context 訂閱 | ✅ |
| P2.3 | 2 | SQLite 增量寫入 | ✅ |
| P2.4 | 2 | 效能基準 | ✅ |
| P3.1 | 3 | Financial Policy 模組 | ✅ |
| P3.2 | 3 | Project ViewModel | ✅ |
| P3.3 | 3 | Upload／Budget／Records VM | ✅ |
| P3.4 | 3 | HuiQian Service | ✅ |
| P3.5 | 3 | AI context-builders | ✅ |
| P4.1 | 4 | 選擇性 Modal→Stack | ✅ |
| P4.2 | 4 | Menu／Account／Search 瘦身 | ✅（MenuRow；SearchFilterRow＋searchViewModel） |
| P5.1 | 5 | Context／計算回歸測 | ✅（含 buildSearchMetadata；完整 Provider 整合測可續） |
| P5.2 | 5 | Widget 模板外提 | ✅ |
| P5.3 | 5 | Assets 優化 | ✅（icon/adaptive 1024；splash 1284×2778；favicon 48；仍共用同一圖稿） |
| P5.4 | 5 | 文件去重（不合併） | ✅（migrations 歸類；EXCHANGE_RATES invariant） |
| P6.1 | 6 | Investment Lot & FIFO Accuracy | ✅（symbol-first、時間排序、matchedCost、qualityIssues） |
| P6.2 | 6 | 報價資料品質 | ✅（per-symbol meta、重試、freshness、過期／失敗 UI） |
| P6.3 | 6 | 歷史月底估值 | ✅（月底前最後收盤、排除 throughDate 後交易） |
| P6.4 | 6 | 統一市值口徑 | ✅（priced/unpriced 拆分、valuation 共用） |
| P6.5 | 6 | 投資組合報酬（Modified Dietz） | ✅（時間加權現金流、期末截斷、缺價回報） |
| P6.6 | 6 | 公司行動與交易成本 | ✅（配股零成本批次、分割／減資列待複核、股息實際/預期、手續費配對入成本／報酬） |

---

## Agent 提示詞（可直接貼）

```text
實作 docs/architecture-refactoring-spec.md 的 <ID>（例如 P1.1）。
遵守 §0.1 禁止事項與 §0.2 勿重複重構。
先補／改失敗測試，再最小改動，跑 npm run smoke。
不要跨 Phase；不要引入新狀態庫；不要合併 ledger/health/cashflow 成巨檔。
完成後更新該檔狀態看板為 ✅，並在 PR／commit 說明驗收如何滿足。
```

---

## 修訂紀錄

| 日期 | 說明 |
|------|------|
| 2026-12-06 | 初版：合併 Gemini 合理項 + 資料正確性 P0 + 分 Phase 驗收 |
| 2026-12-06 | Phase 1 全項落地：遷移標記、匯率 Policy、CSV 多行、分帳統一、merge 副作用、設定寫入拋錯 |
| 2026-12-06 | Phase 2：ledgerEpoch、對帳 SQLite patch、拆 useFinance、效能行為基準 |
| 2026-12-06 | Phase 3：financialPolicy、Project VM、HuiQian service、AI context-builders |
| 2026-12-06 | Phase 4：帳戶／對帳改 Stack；Hamburger MenuRow 抽出；Settings／Search 仍 Modal |
| 2026-12-06 | Phase 5：budget-widget 模板外提；assets 四圖相同 SHA 列為待辦 |
| 2026-12-06 | 續：Records／Budget／Upload viewModel + buildSearchMetadata 測 |
| 2026-12-06 | 續：Search viewModel／FilterRow；assets 正確尺寸 |
| 2026-12-06 | 收尾：scripts/migrations；no-direct-exchange-rates invariant |
| 2026-12-10 | Phase 6 P6.1：symbol-first FIFO lot、時間排序、matchedCost、qualityIssues |
| 2026-12-10 | Phase 6 P6.2／P6.4：per-symbol 報價重試與 freshness、qualityIssues UI、priced/unpriced 市值口徑 |
| 2026-12-12 | Phase 6 P6.3：歷史月底估值改用月底前最後收盤、排除 throughDate 後交易 |
| 2026-12-12 | Phase 6 P6.5：Modified Dietz 區間報酬、時間加權現金流、資產圖顯示期間報酬 |
| 2026-12-13 | Phase 6 P6.6：股息實際入帳、配股零成本批次、手續費配對入成本與報酬 |
| 2026-12-13 | Phase 6 修補：資產曲線截到今天、健檢淨資產加回持股內買進手續費 |
| 2026-12-13 | Phase 6 修補：賣出入帳核對；`理財投資/股票` 稅費列轉為 fee、損失列保留為損失 |
| 2026-12-14 | Phase 6 修補：5／20 日與 YTD 改用基準日持股、YTD 改上一年封關、今日損益排除當日新買 |
| 2026-12-14 | Phase 6 修補：移除未使用的期間累積 timeline；未配對手續費列明細；股票外幣走 `convertAmountToTwd`、未知幣別不當 1:1 |
| 2026-12-15 | Phase 6 修補：健檢只加回有報價持股買進費；費用與現金流按歸屬配對、跨證券帳戶不猜測 |
| 2026-12-15 | Phase 6 修補：期間報酬期初用起始日前收盤、採已對帳實際入帳、FIFO 問題標示估算 |
| 2026-12-15 | Phase 6 修補：股價依最早交易分批回補；時間軸標示實際收盤／估算／缺價月份 |
| 2026-12-15 | Phase 6 修補：投資資料完整性中心與資本損失追蹤，每項可追溯原始帳務 record |
| 2026-12-16 | Phase 6 修補（impeccable）：期間報酬只計期間內 FIFO 問題並列出估算原因；除權息未還原警示移至報酬旁 |
| 2026-12-16 | Phase 6 修補（impeccable）：完整性中心改白話標題／下一步、技術資訊收合、依嚴重度分組並預設隱藏提示；狀態列副標白話 |
| 2026-12-16 | Phase 6 修補（impeccable）：首屏加狀態膠囊；資料狀態收斂為完整性中心入口＋明細 chip；可點指標加 chevron；移除未配對手續費 sheet |
| 2026-12-16 | Phase 6 修補（impeccable）：待補備註／配對異常改開 sheet；統一「期間」用語與日期範圍；移除重複同步 banner；健檢／首頁成長率改中性色並在投資頁註明紅漲綠跌 |
| 2026-12-16 | Phase 6 修補（impeccable）：時間軸資料點以顏色／半徑區分來源並附圖例、稀疏資料標籤；提高投資與健檢小字字級；健檢提示分行；資料狀態備註列點 |
| 2026-12-17 | Phase 6 修補（除權息還原）：同步 FinMind 現金股利事件、歷史月底估值與期間報酬還原期初／現金流、績效基準價還原；FIFO／已實現／目前市值仍用原始收盤，移除未還原警語並於圖說標示 |
