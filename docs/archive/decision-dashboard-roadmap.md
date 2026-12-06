# 財務決策儀表板：增量改造計畫

> 目標：把現有 App 從「記帳統計工具」推進到「個人財務決策儀表板」。
> 原則：不重寫、不換技術棧、不先做 AI；先讓每個數字可信、可解釋、可下鑽。
>
> **路徑備註（2026-12）**：`financeService` 已移除；畫面聚合已共置於 `features/*/`
> （例如 `healthDrilldown` → `features/health/`，dashboard／investment viewModels 同形）。
> 下文若仍寫 `viewModels/` 或 `financeService.ts`，視為歷史路徑，以 feature-map 為準。

---

## 0. 先講結論

目前 repo 已經有相當完整的分析能力，真正的缺口不是「再多幾個圖表」，而是：

1. **沒有一個統一的淨資產口徑**：首頁「資產」是帳戶帳面餘額加總；投資市值只在投資頁／帳戶明細。兩者沒有合成一個可信的淨資產。
2. **分析口徑引擎已經存在，但 UI 沒接**：`HealthScopeOptions.projectLens` 已支援 `daily` / `project` / `all`，健檢頁卻只暴露「全部／個人／共享」。
3. **很多洞察算好了但沒顯示**：`buildHealthDashboard` 會算 `insights`、`recurring`、`upcoming`、`achievements`、`report`，目前 UI 只用到 insights 的「則數」與 upcoming 的「即將 N 筆」。
4. **投資集中度算好了但沒顯示**：`PortfolioInsights` 已有 `allocation`、`accountAllocation`、`top1Weight`、`top3Weight`、`concentrationStatus`，UI 只用了市值／損益。
5. **沒有目標與情境模擬**：只有首頁資產趨勢 modal 裡用「平均月結餘」外推半年／一年／五年，不是可調參數的情境實驗室。
6. **可追溯性只做在健檢頁**：`features/health/healthDrilldown.ts` 已經能把分數／提醒對回交易，但首頁 KPI 沒有同樣契約。

**建議第一刀（垂直切片）**：
`netWorthService`（淨資產口徑）→ 首頁淨資產卡＋組成 → 分析口徑切換 → 洞察卡（含證據與下鑽）。
先把這一條做穿，再做目標與模擬，最後才是 AI。

> **2026-10-27 修訂**：用真實匯出檔實測後，順序改為「先修收入／支出分類口徑，再做淨資產」。
> 原因：目前畫面上已經出現明顯錯誤的數字（例：某月儲蓄率 86.7%），淨資產卡只會是第二個錯數字。證據見 0.1。
>
> **2026-10-27 實作註記**：AI 助手第一版已上線，但只解讀 TypeScript 算好的聚合數字，不讓 LLM 查資料或算數；詳見 2.7。

---

## 0.1 真實匯出檔實測（2026-10-27）

**資料**：`AndroMoney.csv`，7,165 列（38 列 SYSTEM 期初、7,127 列可匯入），
2023-02 ~ 2026-12，5,612 筆支出、649 筆收入、866 筆轉帳、37 個帳戶、26 個專案。
**方法**：直接呼叫 repo 內的 `parseCsvData`、`deriveStockData`、`initializeAccountData`、
`buildHealthDashboard`、`detectRecurringCharges`，不另外寫推論模型。
**隱私**：以下只列聚合數字與分類，不列商家或單筆交易。

### 實測事實與影響

| # | 實測事實 | 影響的現有功能 | 判定 |
|---|---|---|---|
| 1 | 「收入」有 **30.9% 不是收入**：初始設定 1,206,114（13 筆，2023-03-01）、小伊轉帳 581,449、代付 529,046 | 健檢分數、儲蓄率、月報、現金流 Sankey | 必須修 |
| 2 | 首頁與健檢對收入採**不同口徑**：首頁排除代付；`getIncomeExpenseRows` 連代付都納入。兩者都把初始設定與小伊轉帳算成收入 | 同一個月、兩個頁面收入不同 | 必須統一 |
| 3 | **未標專案支出 306 筆 / 881,607**（2026-07 有 14 萬、2026-08 有 12 萬，主要是送禮與醫療） | 預算與個人健檢完全看不到；首頁「生活費」看起來很低 | 必須補「未分類」桶 |
| 4 | 首頁資產 **2,230,633**，但帳戶表格加起來少 **30,000**：`代付` 帳戶 category=`未分類`，`buildAccountTableData` 直接跳過 | 首頁資產與明細對不起來 | 必須修 |
| 5 | 證券戶帳面 935,421（股票 267,350／共享股票 440,071／錼創信託 228,000）；持倉成本 707,356 | 淨資產、投資頁 | 需 `netWorthService`（原計畫不變） |
| 6 | **商家欄 100% 空白**；2,224 筆從備註抽出商家，**4,903 筆 fallback 成「分類-子分類」** | 商家頁、訂閱偵測 | 需資料來源徽章 |
| 7 | `detectRecurringCharges` 只抓到 8 筆，其中 **2 筆是誤判**（50 元飲料、132 元外送），且漏掉 **39 期保險**（1,041–1,061，只因金額浮動就被拆散） | 自動洞察、即將付款 | 改用 Periodic 為第一來源 |
| 8 | AndroMoney `Periodic` 有 **19 條真實週期序列、318 筆** | 目前只用來推算扣款日 | 高 ROI 資料來源 |
| 9 | 投資集中度 **top1 38.4%／top3 88.8%**（依成本） | 投資頁 | 既有欄位未顯示 |
| 10 | 119 組「同日＋同額＋同分類＋同帳戶」支出 | 匯入去重（只比 uid） | 匯入後審核清單 |
| 11 | 124 筆外幣（MYR／PHP／VND／USD）用固定匯率換算 2023–2026 | 跨年統計 | 需標示或用交易日匯率 |
| 12 | `時間` 空白 **34.7%** | 行為分析（時段） | `hasReliableTime` 已算，需在 UI 標示 |
| 13 | 投資「投入本金」= 累計轉入 4,139,333，但賣出回銀行 4,288,618 | `principal`／`discrepancy` | 欄位語意錯誤，勿顯示為「本金」 |
| 14 | 4 筆未來日期（2026-10-29 之後）由 Periodic 產生 | 月度統計 | 需要 as-of 截止 |

補充：日常生活費（納入專案、共同開銷折半）近 12 個月的中位數約 **25,540／月**，
平均 **27,473／月**，但同期未分類支出平均 **36,051／月**。
也就是說「生活費」看起來很穩，實際總流出高出許多 —— 這正是目前首頁最容易誤導人的地方。

### 對應的功能調整（重用／重構／新增）

| 動作 | 內容 | 檔案 | CSV 證據 |
|---|---|---|---|
| **新增** | 收入分類器：`salary`／`bonus`／`investment_realized`／`dividend`／`interest`／`gift`／`reimbursement`／`passthrough`／`internal_transfer`／`opening_balance`／`other` | 新增 `services/incomeClassification.ts` | 事實 1、2 |
| **重構** | `getIncomeExpenseRows`、`buildHealthDashboard`、`computeCashFlowSplitMonth`、`evaluateHealthRules`、首頁 `processAndAggregateRecords` 全部改呼叫同一 classifier | `financialHealthService.ts`、`aggregationService.ts`、`cashFlowClassification.ts` | 事實 2 |
| **新增** | 支出三桶 `living`／`project`／`untagged`（投資費用另計），UI 必須同時顯示三桶 | `viewModels/dashboardViewModel.ts`、`app/(tabs)/index.tsx`、`health.tsx` | 事實 3 |
| **修 bug** | `未分類` 帳戶歸到「其他」資產類別並顯示，不可靜默丟棄 | `viewModels/dashboardViewModel.ts`、`config/constants.ts` | 事實 4 |
| **新增** | `netWorthService`：非證券帳戶用帳面、證券戶用市值／成本／帳面三態，輸出 `valuation` 與 `coverage` | 新增 `services/ledger/netWorthService.ts` | 事實 5 |
| **重構** | 固定支出偵測改為 **Periodic 優先**：`Periodic` → 商家＋金額容差 → 排除 <100 元與 <3 期 | `financialHealthService.ts` | 事實 6、7、8 |
| **接 UI** | 投資集中度卡（top1／top3／帳戶配置／`concentrationStatus`） | `app/(tabs)/investment.tsx` | 事實 9 |
| **新增** | 匯入後「疑似重複」與「未標專案」審核清單，重用 `analyzeImport().reviewHints` | `components/UploadSection.tsx`、`services/records/recordAuditService.ts` | 事實 10 |
| **修 bug** | `AccountInvestmentSummary.principal` 註解與語意改成「累計轉入」，`discrepancy` 改名為 `netTransferVsCost`，或直接移除 | `viewModels/accountInvestmentViewModel.ts` | 事實 13 |
| **新增** | 所有月度聚合加 `asOf` 截止，預設今天 | `financialHealthService.ts` | 事實 14 |

### 修訂後的第一刀（依序）

1. **PR1：口徑** — `incomeClassification` ＋ 支出三桶（純 service＋測試，不動 UI）
2. **PR2：首頁說實話** — 顯示「總流出 = 日常＋專案＋未分類」，修掉 30,000 未分類帳戶
3. **PR3：淨資產** — `netWorthService` ＋ 首頁淨資產卡（原 Sprint 1）
4. **PR4：洞察** — Periodic-first 固定支出 ＋ 把已算好的 insights／recurring／upcoming／achievements 接出來
5. **PR5：投資** — 集中度卡 ＋ 帳戶配置

### PR1／PR2 驗收條件

- 初始設定、代付、內部轉帳不出現在「收入」，只出現在「期初／移轉」。
- 同一個月，首頁與健檢的「收入」「支出」完全相等（同一 classifier）。
- 每月 `日常 + 專案 + 未分類 == 總支出`，差額 < 1 元。
- 首頁資產 == 帳戶表格合計（含未分類帳戶）。
- 未分類支出可一鍵篩選並指派專案，指派後不修改採用日之前的交易。

---

## 1. 現況盤點

| 能力 | 現況 | 主要位置 | 判定 |
|---|---|---|---|
| 匯入正規化 | 中文欄名 → `NormalizedRecord`；`buildRecordIndex` 是共用衍生層 | `services/core/recordIndex.ts` | ✅ 可重用 |
| 交易去重 | 以 `uid`／`id` 增量合併；`upsertRecordsById` | `services/records/csvImportService.ts` | ✅ 可重用 |
| 轉帳／代付辨識 | `normalizeTransaction` 回傳 `transfer`／`special`；統計時排除 | `services/core/transactionNormalization.ts` | ✅ 可重用 |
| 投資辨識 | 從證券帳戶轉帳備註解析買賣、股息、公司配股 | `services/investment/stockTradeService.ts` | ✅ 可重用；注意資料品質 |
| 專案分類／分帳 | `splitProjects` 專案折半；專案定義與採用日 | `services/core/attribution.ts`、`projectDefinitions.ts`、`projectAdoptionDates.ts` | ✅ 可重用 |
| 財務健檢與 KPI | 分數、收支、儲蓄率、結構、趨勢、洞察、訂閱、即將付款、成就 | `services/health/financialHealthService.ts` | 🟡 引擎完整、UI 只用一部分 |
| 生活成本 vs 一次性 | `projectLens` 可切 `daily` / `project` / `all` | `financialHealthService.ts` | 🟡 UI 未暴露 |
| 淨資產 | 首頁加總帳戶餘額；投資市值另計 | `aggregationService.ts`、`portfolioService.ts` | ❌ 缺統一公式 |
| 資產配置／集中度 | 持倉配置圖在持股明細；`concentrationStatus` 未用 | `portfolioService.ts`、`InvestmentPnlSection.tsx` | 🟡 資料有、首頁沒有 |
| 目標／預備金 | 無資料模型 | — | ❌ 缺 |
| 情境模擬 | 只有平均月結餘外推 | `app/(tabs)/index.tsx` 資產趨勢 modal | ❌ 缺 |
| 可追溯分析 | 健檢分數／提醒可下鑽到交易 | `viewModels/healthDrilldown.ts` | 🟡 只覆蓋健檢 |
| 時間維度 | 記錄頁日／週／月／年；分析頁日期區間＋7/30/90/180/365 天 | `records.tsx`、`DateRangeSelector.tsx` | 🟡 缺季度／自訂分析期間 |
| AI 分析 | 第一版已實作：聚合上下文＋Groq 對話，數字仍由 TypeScript 計算 | `services/ai/`、`app/(tabs)/assistant.tsx` | 🟡 可用；口徑與 UI 持續調整 |

---

## 2. 核心設計決策

### 2.1 把「分析口徑」變成第一級概念

不要為每個頁面各寫一套 filter。建立一個薄層，包住現有 `HealthScopeOptions`：

```ts
// services/analysis/analysisScope.ts
export type AnalysisLens = 'all' | 'living' | 'project' | 'netWorth';

export type AnalysisScope = {
  lens: AnalysisLens;
  ownership: 'all' | 'personal' | 'shared';
  period: { start: Date; end: Date };
  excludedAccounts: string[];
  excludedProjects: string[];
  includeTravel: boolean;
};
```

四個口徑的定義：

| 口徑 | 用途 | 實作 |
|---|---|---|
| `all` | 全部現金流，看真實資金進出 | `projectLens: 'all'` |
| `living` | 一般生活成本，排除資本／事件／旅遊與投資本金 | `projectLens: 'daily'` + `excludedProjects` |
| `project` | 只看裝潢、婚禮、旅遊、醫療等一次性專案 | `projectLens: 'project'` |
| `netWorth` | 資產、負債、投資損益 | 新的 `netWorthService`，不是收支 filter |

**不要**在 UI 重新發明 `isCapitalOrTravelProject`、`splitProjects`、`excludeTravelProjects`；全部走 `applyHealthScope` / `getIncomeExpenseRows`。

UI 只需要一個共用元件（放在日期導覽列下方）：

```
[ 全部現金流 ] [ 一般生活 ] [ 專案成本 ] [ 淨資產 ]
```

### 2.2 淨資產：用「替代」而不是「相加」

這是整個計畫最容易算錯的地方。

首頁現在的「資產」是：

```
Σ 所有帳戶帳面餘額（信用卡為負）
```

投資頁的「總市值」是：

```
Σ 持股 × 最新收盤價
```

**不能把兩者相加**，因為證券帳戶的帳面餘額通常只是轉入本金，會和持倉市值重複計算。

建議公式：

```
淨資產 =
  非證券帳戶帳面餘額（現金、銀行、儲值卡、其他）
+ 證券帳戶估值
+ 負債（信用卡負餘額，直接以負數計入）
```

證券帳戶估值規則：

| 情況 | 估值 | 標記 |
|---|---|---|
| 持倉全部有收盤價 | 市值 | `market` |
| 部分缺價 | 持有成本 | `partial_cost` |
| 完全沒有可解析持倉（例如 `錼創信託`） | 帳面餘額 | `ledger` |

回傳值至少要有：

```ts
type NetWorthSnapshot = {
  asOf: string;
  assets: number;
  liabilities: number;
  netWorth: number;
  composition: Array<{
    assetClass: string;
    value: number;
    accounts: Array<{ name: string; value: number; valuation: 'ledger' | 'market' | 'partial_cost' }>;
  }>;
  coverage: { priced: number; total: number; missingSymbols: string[] };
};
```

重點：

- 每個證券帳戶只能選一種估值，不能「帳面 + 市值」。
- 缺價時要顯示「以成本估算」，不要假裝即時。
- 排除帳戶（`excludedAccounts`）要一致套用。
- 測試一定要有：信用卡負餘額、缺價、`錼創信託`、排除帳戶、同一檔股票跨帳戶。

### 2.3 KPI 可追溯契約

不要做通用 BI 引擎；做一個小而明確的 registry，覆蓋首頁 8–10 個 KPI：

```ts
type MetricDefinition = {
  id: string;
  label: string;
  unit: 'TWD' | 'percent' | 'months';
  formula: string;          // 給人看的中文公式
  scope: AnalysisLens;
  evidence: 'records' | 'accounts' | 'positions' | 'series';
  drilldown?: (ctx: AnalysisContext) => DrilldownResult;
};
```

UI 用同一個 `MetricCard`：

- 點擊 → `MetricExplainSheet`
- 顯示：數值、期間、口徑、公式、排除條件、來源筆數
- 「查看明細」→ 現有 `DetailModal`（交易）或 `AccountDetailModal`（帳戶）

現有 `healthDrilldown.ts` 已經是正確方向，應該把它一般化成 `viewModels/analysisDrilldown.ts`，而不是每個頁面各做一個 modal。

### 2.4 洞察：先顯示已經算好的，再談新增規則

`evaluateHealthRules` 已經有幾十條規則。第一階段不要重寫規則引擎，而是：

1. 擴充 `HealthInsight`：

```ts
type HealthInsight = {
  id: string;
  severity: 'info' | 'warning' | 'danger';
  title: string;
  detail: string;
  amount?: number;          // 影響金額
  evidence?: { recordIds?: string[]; account?: string; project?: string };
  action?: { label: string; target: 'records' | 'budget' | 'investment' };
};
```

2. 首頁新增「本月值得關注」卡片清單，每張卡顯示：
   - 嚴重度
   - 影響金額
   - 一句證據（例如「餐飲比近 6 個月中位數高 32%」）
   - 「查看交易」→ 既有 drilldown

3. 把 `recurring`、`upcoming`、`achievements` 接出來：
   - 訂閱費用增加 → `detectRecurringCharges`
   - 未來 45 天已知支出 → `getUpcomingPayments`
   - 現金是否足夠 → 新規則，使用淨資產中的流動資產 vs 未來支出

4. 新增規則優先序：
   - 現金不足以支應未來 45 天固定支出（danger）
   - 年度專案預算即將超標（warning）
   - 訂閱費用較前期增加（warning）
   - 投資集中度過高（warning，使用 `concentrationStatus`）
   - 生活成本連續三個月上升（已有）

### 2.5 目標與情境：先做 deterministic，不做 AI

新增 `services/planningService.ts` 與 `financial_goals.json`（沿用 `jsonFileStore` 模式，不要改 SQLite schema）。

第一版只做三種目標：

| 目標 | 進度定義 |
|---|---|
| 緊急預備金 | 流動資產 ÷（近 6 個月生活支出平均 × 目標月數） |
| 自訂金額目標 | 目前指定資產 ÷ 目標金額 |
| 年度支出基金 | 建議每月預留 = 過去 12 個月非日常專案支出 ÷ 12（顯示為「建議預留」，不是已存金額） |

情境模擬用純函數：

```ts
computeScenario({
  initialAssets,
  monthlyContribution,
  annualReturnRate,
  years,
  monthlyLivingCost,
});
```

回傳：期末資產、總投入、總報酬、逐年／逐月序列、剩餘現金流。
**不要**把模擬結果寫成「預測」；UI 要標示「假設報酬率，非實際持倉」。

第一版 UI 不需要新增 native slider 依賴；用 preset chips + `TextInput` 即可。若之後要滑桿，再評估 `@react-native-community/slider`（需 native build）。

### 2.6 AI：只做「問題 → 查詢」，不讓 LLM 算數字

Phase 3 才做，且必須是 optional：

```
使用者問題
  →（可選 LLM）轉成 AnalysisQuery JSON
  → 既有 deterministic engine 計算
  → 產生圖表／卡片／明細
```

```ts
type AnalysisQuery = {
  metric: 'expense' | 'income' | 'savingsRate' | 'netWorth' | 'projectCost';
  period: { start: string; end: string };
  compare?: { start: string; end: string };
  lens: AnalysisLens;
  groupBy?: 'category' | 'project' | 'month' | 'account';
  filters?: { category?: string; project?: string; account?: string };
};
```

限制：

- 不要把整份 CSV 或交易明細丟給 LLM。
- LLM 只輸出查詢條件；所有數字由 TypeScript 計算。
- 沒有 LLM 時，仍可用「快速問題」模板（今年 vs 去年、旅遊花費、餐飲變化）運作。
- 每個答案都要能回到 `MetricDefinition` 與交易明細。

### 2.7 已實作：AI 助手第一版（2026-10-27）

與 2.6 的「只輸出查詢 JSON」不同，第一版採更保守的做法：**LLM 不負責查詢與計算，只負責解讀已算好的聚合上下文**。

- 位置：隱藏 tab `app/(tabs)/assistant.tsx`，由漢堡選單「AI 財務助手」開啟。
- 供應商：Groq OpenAI 相容端點；預設 `openai/gpt-oss-120b`，可切 `openai/gpt-oss-20b`、`qwen/qwen3.8-27b`。
- 上下文：`services/ai/aiContext.ts` 只產生月度、分類、專案、常用商家、帳戶餘額、投資成本、固定扣款候選、預算與資料品質等彙總；**不含逐筆交易、備註或發票明細**。
- 數字契約：`categoryChanges`、`budget.remaining`、`dailyLivingExpense` 等增減與餘額都先由 TypeScript 算好，提示詞要求模型直接引用，不可自行加減。
- 隱私：沒有金鑰就不會呼叫 API；金鑰放 `.env.local` 的 `EXPO_PUBLIC_GROQ_API_KEY` 或 App 內設定，只存本機（未加密）。
- 免費額度：Groq 免費方案的 input tokens／分鐘（ITPM）比 context window 小很多。Qwen 上限 7000，完整 prompt 實測 7398，會回 413 `Request too large ... (ITPM)`；因此 `buildPromptContext` 提供 `full`／`compact`／`minimal` 三種裁切，Qwen 用 `compact`（實測 3329 prompt tokens），`askAssistant` 遇到 `too-large` 會自動用 `minimal`、去掉歷史再重試一次。
- 已知限制：`fixedExpense` 依預算設定的固定專案分組，未設定時為 0；固定扣款仍是 heuristic 候選；沒有即時報價，因此不推論投資市值。免費方案下 Qwen 約每分鐘只能問 1～2 次，超過就得等額度重置。

---

## 3. 分階段路線圖

### Sprint 1：資料可信度與新首頁（最高優先）

| # | 任務 | 檔案 | 完成條件 |
|---|---|---|---|
| 1.1 | 淨資產服務 | 新增 `services/ledger/netWorthService.ts` | 口徑正確、缺價 fallback、測試齊全 |
| 1.2 | 淨資產 ViewModel | 新增 `viewModels/netWorthViewModel.ts` | 產出首頁卡＋組成＋月度變化 |
| 1.3 | 首頁 hero | `app/(tabs)/index.tsx` | 淨資產、本期變化、資產／負債組成可點擊 |
| 1.4 | 分析口徑控制 | 新增 `components/analysis/AnalysisLensControl.tsx` | 首頁／健檢頁可切四種口徑 |
| 1.5 | 健檢頁接口徑 | `app/(tabs)/health.tsx`、`viewModels/healthViewModel.ts` | `projectLens` 真的送到 engine |
| 1.6 | 洞察卡 | 新增 `components/analysis/InsightCard.tsx` | 顯示金額、證據、可下鑽 |
| 1.7 | KPI 解釋 sheet | 新增 `components/analysis/MetricExplainSheet.tsx` | 每個首頁 KPI 都有公式與來源 |
| 1.8 | 資料覆蓋徽章 | 首頁／投資頁 | 缺價、未對應帳戶、未解析備註可見 |

**Sprint 1 驗收**

- 淨資產 = 非證券帳戶餘額 + 證券估值 + 負債，且不會重複計算。
- 首頁任一張 KPI 卡都能看到：期間、口徑、公式、來源筆數、明細。
- 切到「一般生活」時，旅遊／裝潢／婚禮不會混進日常成本。
- `npm test` 與新增測試全綠。

### Sprint 2：決策與預測

| # | 任務 | 檔案 | 完成條件 |
|---|---|---|---|
| 2.1 | 財務目標模型 | `types.ts`、`services/planningService.ts` | 目標可新增／編輯／持久化 |
| 2.2 | 緊急預備金 | `viewModels/planningViewModel.ts` | 用生活支出與流動資產計算進度 |
| 2.3 | 情境實驗室 | `services/scenarioService.ts`、`app/planning/scenario.tsx` | 可調投入、報酬率、年數；純函數測試 |
| 2.4 | 年度支出基金 | `planningService` | 顯示建議每月預留，不假裝已存 |
| 2.5 | 投資集中度 | `app/(tabs)/investment.tsx` | 顯示 top1/top3、帳戶配置、集中度警示 |
| 2.6 | 淨資產歷史 | `services/netWorthTimelineService.ts` | 用歷史月底價；缺價要標示 |
| 2.7 | 季度／自訂期間 | `DateRangeSelector.tsx`、analysis scope | 季度與自訂區間可用 |

**注意**：`computeInvestmentAssetTimeline` 是把所有月份都用「最新收盤價」估值，不能直接當淨資產歷史。淨資產歷史要另寫「每月月底價」版本，或明確標示為「以現價重估的持股市值」。

### Sprint 3：可互動分析（AI 可選）

| # | 任務 | 完成條件 |
|---|---|---|
| 3.1 | `AnalysisQuery` schema + deterministic executor | 不靠 LLM 也能回答固定題型 |
| 3.2 | 快速問題模板 | 今年 vs 去年、旅遊花費、餐飲變化、儲蓄率 |
| 3.3 | 可選 LLM adapter | 只把問題轉 query；失败时 fallback 模板 |
| 3.4 | 儲存分析視圖 | 保存口徑、期間、groupBy，可重複比較 |
| 3.5 | 圖表與明細綁定 | 每個答案都能跳到來源交易 |

---

## 4. 可以直接交辦的任務清單

### Task A：建立淨資產服務

- 新增 `services/ledger/netWorthService.ts`
- 輸入：`RawRecord[]`、`AccountsSummaryMap`、`StockPosition[]`、`StockPriceCache`、`excludedAccounts`
- 重用：`SECURITIES_ACCOUNTS`（`stockTradeService.ts`）、`buildPortfolio`（`portfolioService.ts`）、`ASSET_CLASSES`（`config/constants.ts`）
- 測試：`__tests__/netWorthService.test.ts`
- 必測案例：
  1. 現金 10 萬 + 信用卡 -2 萬 → 淨資產 8 萬
  2. 證券帳戶帳面 50 萬、持倉市值 60 萬 → 只算 60 萬
  3. 缺價 → 用成本，`coverage` 標記
  4. `錼創信託` 無持倉 → 用帳面
  5. 排除帳戶不計入

### Task B：首頁淨資產卡

- 修改 `app/(tabs)/index.tsx`
- 新增 `viewModels/netWorthViewModel.ts`
- 卡片內容：淨資產、較上期變化、資產／負債、估值覆蓋率
- 點擊 → 資產組成 sheet（可重用 `AccountDetailModal` 的視覺語言）
- 不要移除既有帳戶明細與趨勢，放在下方

### Task C：分析口徑切換

- 新增 `components/analysis/AnalysisLensControl.tsx`
- 首頁與健檢頁共用
- 把 lens 映射到 `HealthScopeOptions`：
  - `all` → `projectLens: 'all'`
  - `living` → `projectLens: 'daily'`
  - `project` → `projectLens: 'project'`
- 測試：`__tests__/analysisScope.test.ts`（四種 lens 的 totals）

### Task D：洞察卡與可追溯

- 擴充 `HealthInsight`（`amount`、`evidence`、`action`）
- 新增 `components/analysis/InsightCard.tsx`
- 首頁新增「本月值得關注」
- 重用 `buildInsightDrilldown`
- 測試：每個 insight id 都能產生 drilldown 或明確標示不可下鑽

### Task E：投資集中度

- `app/(tabs)/investment.tsx` 新增配置區塊
- 使用既有 `insights.allocation`、`accountAllocation`、`top1Weight`、`top3Weight`、`concentrationStatus`
- 顯示：前三大持股占比、集中度狀態、帳戶配置
- 不需要新資料來源

### Task F：情境實驗室

- 新增 `services/scenarioService.ts`
- 純函數：月複利、每月底投入
- 測試：0% 報酬、負報酬、0 年、每月投入 0、期末資產
- UI 先放 `app/planning/scenario.tsx`，從首頁／目標頁進入，不急著加 tab

---

## 5. 現在不要做

| 不要做 | 原因 |
|---|---|
| 換成 TanStack Query / Zustand | 目前沒有後端 API；狀態與持久化已由 Context + services 管理，換掉只會增加遷移成本 |
| 換成 Recharts / ECharts | 現在是 React Native，`react-native-gifted-charts` 已在用；Recharts 是 DOM 導向 |
| 導入 TanStack Table | RN 沒有 DOM table；現有 FlashList + 自訂表格已足夠 |
| 一次加 5 個新 tab | 先讓首頁與健檢頁決策化；「規劃」先用子路由，內容成熟再升 tab |
| 讓 LLM 直接算財務數字 | 不可驗證；先做 deterministic engine |
| 把投資市值直接加到首頁資產 | 會和證券帳戶帳面重複計算 |
| 用 `computeInvestmentAssetTimeline` 當淨資產歷史 | 它是用最新價重估所有月份，不是歷史市值 |
| 批次修改歷史交易 | 與 `docs/record-tuning-guide.md` 的保守原則衝突 |
| 為目標資料改 SQLite schema | 目標／設定用 JSON 即可，避免 migration |

---

## 6. 需要你拍板的產品決策

1. **淨資產是否包含 `錼創信託`？**
   建議：先用帳面餘額，標記 `ledger`，不假裝市值。
2. **緊急預備金要用「個人」還是「全部」生活支出？**
   建議：預設全部，可切個人；共享支出已折半。
3. **年度支出基金是「建議預留」還是「實際帳戶」？**
   建議：第一版只做建議預留，避免發明不存在的餘額。
4. **情境模擬要不要通膨？**
   建議：第一版名目報酬，明確標示；通膨留到第二版。
5. **AI 助理是否允許把聚合資料送到雲端？**
   已實作：使用者必須自行提供 Groq 金鑰才會送出聚合上下文；清除金鑰即停用。仍只送彙總，不送逐筆交易或備註。

---

## 7. 建議的第一個 PR

> 2026-10-27 修訂：實測後第一個 PR 改為「收入／支出分類口徑」，淨資產往後順延一位。理由見 0.1。

**PR1（最新建議）**：只做口徑，不動 UI。

1. 新增 `services/incomeClassification.ts` + 測試
2. `getIncomeExpenseRows` 與首頁聚合改用它
3. 支出三桶 `living`／`project`／`untagged`
4. 驗收：初始設定／代付／內部轉帳不進收入；`日常＋專案＋未分類 == 總支出`

**PR2**：首頁顯示三桶與總流出，修掉 30,000 未分類帳戶。

**PR3（原第一刀）**：淨資產垂直切片。

1. `services/ledger/netWorthService.ts` + 測試
2. `viewModels/netWorthViewModel.ts` + 測試
3. 首頁多一張「淨資產」卡（放在最上方）
4. 點擊卡 → 顯示資產／負債組成與估值覆蓋率

這樣就能回答簡報裡的第一個問題：**「我現在有多少淨資產？」**
而且每個數字都能對回帳戶與持倉 —— 前提是上面的收入／支出數字已經可信。

---

## 8. 2026-10-28 實作進度

### 已完成

1. **收入口徑**：新增 `services/ledger/incomeScope.ts`，用 `countsAsIncome`／`recurring`／`cashIn` 三個旗標分類 15 種收入。首頁、健檢、AI、首頁 12 期趨勢都共用同一套規則。
2. **代墊**：新增 `services/health/advanceService.ts`。代付兩側都不進收支 KPI，但健檢頁新增「代墊未回收」卡與明細；`代付` 同時有付款與收款的列視為轉帳，不算代墊。
3. **淨資產**：新增 `services/ledger/netWorthService.ts`，只算帳面餘額（不含未實現投資損益）；健檢頁顯示「帳面淨資產成長」。
4. **現金結餘率**：首頁與健檢改名，並把 12 個月平均改成「合計淨額 ÷ 合計收入」，避免低收入月份被放大。
5. **首頁口徑標註**：首頁 KPI 下方可展開口徑說明；收入／支出明細的金額已按同一份額折半，列表合計會等於卡片。
6. **AI context**：`advances` 與新口徑 notes 已同步，compact profile 仍只送聚合數字。
7. **分帳設定 UI**：`ProjectSettingsModal` 的「分帳規則」改為列出所有含旅遊的專案，每個專案直接標示 `50%`／`全額`，並顯示目前折半的專案摘要。旅遊列標「旅遊」徽章且開關禁用。
8. **旅遊防護**：新增 `projectDefinitions.isTravelProjectName`／`sanitizeSplitProjects`，載入、儲存與 `splitFactor` 三處都會擋掉旅遊專案，舊設定殘留也不會被折半；新增 `services/splitRules.test.ts`。
9. **資料品質**：新增 `services/health/dataQualityService.ts`（重複候選、未標專案、缺時間、未來日期、外幣、空商家），`aiContext` 改用它，畫面與 AI 不再各算一套。健檢頁新增「資料品質」卡，可點開看未標專案明細與重複候選（同組相鄰）。實測全部期間：重複 31 組／62 筆、未標專案 306 筆／$881,607（佔支出 8.8%）。

### 2026-11-02 追加

10. **投資市值**：新增 `services/investment/investmentValuationService.ts`。帳面淨資產加「未實現損益」即為含市值口徑；缺報價的持倉以成本計並在卡片標示檔數。健檢淨資產卡改為「淨資產（含市值）」，hint 顯示未實現損益、報價日期與缺價檔數。
11. **代墊帳齡**：`buildAdvanceSummary` 新增 FIFO 沖銷後的 `oldestOutstandingDate`／`oldestOutstandingDays`／`outstandingCount`；健檢卡顯示「最久 N 天」。
12. **未來預估修正**：`AssetPeriodHistory` 新增 `cashNet`（實際淨流、不折半、排除期初／代付／轉帳）。預估卡起點是實際總餘額，所以成長率改用 `cashNet`；並改成「先月化再乘 6／12／60」，修掉選 7 天卻顯示半年後的錯誤。另保留個人份額口徑對照。
13. **未標專案唯讀檢視**：`dataQualityService.groupUntaggedRecords` 依子分類分組並帶原始紀錄；新增 `components/health/UntaggedReviewSheet.tsx`（金額排序、點分類看逐筆、可切全部明細）。**不在 App 內改帳**：資料一律先在 AndroMoney 補好專案再匯出 CSV，App 只負責審視。

### 尚未處理

- 婚禮寶典內含個人與共同支出，尚未折半（若改 50%，結餘率 20.9% → 28.4%）。
- 旅遊維持全額：使用者用不同專案分開記錄（共享卡與樂天可能各有一筆），不列入 `splitProjects`。
- 自訂折半比例（例如婚禮 60/40）未做：`splitFactor` 仍回傳 `1 | 0.5`，呼叫點多，需先改成可設定比例。
- 固定支出清單／儲蓄率目標尚未做。

