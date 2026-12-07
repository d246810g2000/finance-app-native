# P0＋P1 實作規格：統一分析口徑 × 財務洞察中心

基準版本：`894ac15`（2026-12-07）  
修訂：併入 MTD／快取、MonthState、預算歸屬、商家同期間、去重與 drilldown 必修條件（2026-12-07）。

原則：補強既有 `services/health/*` 與健檢頁，**不**新建平行規則引擎／狀態庫；不改 AndroMoney 原始交易；不引入 Redux／Zustand。

| 階段 | 目標 | 建議 commits |
|------|------|----------------|
| **P0** | 期間正確、歸屬正確；比較數字可信 | 2～3 |
| **P1** | 「本月值得注意」可下鑽、可排序 | 3～4 |

P2～P5 **不在本規格實作範圍**；僅預留型別與 prefs 接縫。

**每個 Slice 結束必須：** `npm run verify` 與 `npm run smoke`；有本機 `data/AndroMoney.csv` 時加跑 `npm run test:csv`。

---

## 0. 產品決策（實作前鎖定）

### D1｜洞察與 KPI 使用同一 ownership

健檢頁切「個人／共享／全部」時：

- KPI、Sankey、**所有比較類洞察**一律吃 `applyHealthScope`（含專案受益歸屬）後的列。
- **禁止**畫面寫「個人｜…」但底層用全戶 `includedCategorySpend`。
- **禁止**只用 `PERSONAL_ACCOUNTS.includes(付款帳戶)` 當 ownership；必須重用 `financialHealthScope` 的歸屬（例如個人帳戶付「共同開銷」→ 共享）。

### D2｜預算規則：同一限額 × scoped spend

`over-budget-*`：

1. 預算**限額**不因 ownership 對半或縮放（切個人／共享仍用同一 `monthlyLimit`）。
2. **實際 spend**＝既有個人／共享歸屬 ∩ `excludedAccounts` ∩ 預算 `includedProjects`。
3. title 標 `預算｜`（可再加 scope 前綴）；detail 註明口徑。
4. **禁止**把未過濾的全戶 `RecordIndex` 傳進已過濾 `records` 的 `calculateBudgetStatus`（index 會把其他帳戶月份資料帶回來）。可：對 scoped raw 重建 index、或不傳 index、或讓 API 接受已對齊的 index。

### D3｜未結束月份：同經過天數（首選）

| 目標月 `MonthState` | 本月統計 | 對照月統計 |
|---------------------|----------|------------|
| `open` | 1 日～asOf（同日結束） | 各對照月 1 日～**相同經過天數** |
| `closed` | 完整月份 | 完整月份 |
| `future` | **不產生**比較類洞察 | — |

分數用的 `referenceLivingExpense`（固定照實＋變動外推）可保留，但 KPI／insight 必須標清比較模式。  
**禁止**開月 MTD 對完整上月卻不標示。

### D4｜百分比單位

`HealthInsight.deltaPct` 與趨勢服務一律用**小數**：`0.32`＝+32%、`-0.15`＝−15%、無法比較＝`null`。  
既有 `pctChange()` 回傳的是「百分點數字」（32），接入洞察時必須 `/100`；基準為 0 時不得產生 `Infinity`／`NaN`（用 `null`，新商家另案）。

### D5｜不做的事（本階段）

- 不改 CSV／SQLite upsert、不擴 live FX、不加目標／現金流預測 UI。
- 不把 Budget 頁 `expenseSpikeService` 硬合併進 health。
- 不新增全域狀態庫；洞察已讀／忽略可 P1.5 再用 `jsonFileStore`。

---

## 0.1 必修條件（每個 Slice 開工前自檢）

實作前必須滿足；違反即視為規格失敗，即使測試「有跑過」。

1. **MTD 不得讀完整月 `monthlyCache`**  
   `buildHealthDashboard` 建的 `monthlyCache` 是整月合計。開月比較必須走 `aggregateDateWindow(start,end)`（或等價），**禁止** `aggregateMonth(..., scope.monthlyCache)` 拿來當 MTD。歷史 `closed` 月可用整月 cache。

2. **`MonthState = future | open | closed`**  
   未來月不是 `open`。目標月最後一天在 `asOf` 未過 `monthEnd` 前仍為 `open`。對照窗用 `alignedElapsedWindow(compareMonth, elapsedDays)`，**不要**把「牆上今天的日號」套到已選的歷史月。

3. **預算 ownership＝Health 同一套歸屬**  
   抽出／重用 scope 判斷；再套 `includedProjects`。測：個人付共同開銷不計個人、計共享；排除帳戶全範圍不计；切 scope **不**改限額。

4. **`living-spend-spike` 與預算解耦**  
   移除 `if (!budgets.length)` 閘門。預算超支與生活總支出暴衝可並存；刷屏靠 P1 去重，不靠關閉規則。

5. **`merchant-freq` 先定 `windowEnd` 再算 `windowStart`**  
   open：`windowEnd = asOf`；closed：`monthEnd`。  
   `windowStart = max(monthStart, startOfDay(addDays(windowEnd, -6)))`。  
   規則與 `buildInsightDrilldown` **同一窗**；首選 insight 帶 `recordIds`，下鑽只依 ID。

6. **商家趨勢 `delta*` 只用同期間基準**  
   `avgElapsed*`（前三個月相同經過天數）算變化率；`avgFullMonth*` 僅作水準參考文案。禁止 7 天對 30 天直接算跌幅。

7. **去重鍵**  
   `subjectKey` 有值 → `` `${kind}:${subjectKey}` ``；否則 `` `${kind}:${id}` ``。禁止把多則無 subject 的 `cashflow` 合成一則。

8. **`recordIds`＝`TransformedRecord.id`**  
   含比較基準期間相關列（不只本月）。分類／商家／YoY／freq／outlier 皆然。

---

## P0 — 統一分析基礎

### P0.1 `monthProgress` 與日期窗

**新增** `services/health/monthProgress.ts`：

```ts
export type MonthState = 'future' | 'open' | 'closed';

export type MonthProgress = {
  elapsed: number; // open＝asOf 日號；closed＝當月天數；future＝0
  total: number;
  state: MonthState;
};

export function monthProgress(targetMonth: Date, asOf: Date): MonthProgress;

/** 目標月：open → [月初, asOf 日末]；closed → 整月；future → 空窗或呼叫端跳過 */
export function monthAnalysisWindow(
  targetMonth: Date,
  asOf: Date,
): { start: Date; end: Date; progress: MonthProgress } | null;

/** 對照月：傳入目標月決定的 elapsedDays（closed 則用對照月全長） */
export function alignedElapsedWindow(
  compareMonth: Date,
  elapsedDays: number,
): { start: Date; end: Date };
```

- `financialHealthScore.ts` 改用此模組；刪私有 `open: boolean` 實作。
- 單元測：未來月 `future`；月中 `open`；歷史月＋今天 asOf → 目標 `closed`、對照整月；月底當日上午仍 `open`。

### P0.2 日期區間聚合（堵住 cache 漏洞）

在 `financialHealthAggregate.ts`：

```ts
export function aggregateDateWindow(
  rows: TransformedRecord[],
  start: Date,
  end: Date,
  config: BudgetGlobalConfig,
): MonthlyAggregate;
```

- **重用**與 `aggregateMonth` 相同的收入／支出／分類／固定／現金流累加邏輯（抽 private `accumulateRow` 或內部共用），禁止複製兩套公式。
- 比較類規則：`open` → 各月 `aggregateDateWindow`；`closed` → 可用 `aggregateMonth`＋cache；**MTD 路徑禁止讀 monthlyCache**。
- 測試：同一 `scopedRows`＋cache 存在時，MTD 窗回傳 ≠ 整月 cache。

### P0.3 Rules／Budget／asOf 配線

`financialHealthRules.ts`＋`healthViewModel`／`buildHealthDashboard`：

| 規則 | 要求 |
|------|------|
| `cat-rise-*` | scoped 分類合計；依 D3 窗；勿 `includedCategorySpend` 全戶 |
| `living-spend-spike` | **有無預算都跑**；same-elapsed vs 對照 |
| `fixed-up-20` / 負現金流／儲蓄等 | 同上期間語意 |
| `over-budget-*` | D2 歸屬＋includedProjects；限額不變；index 與 records 對齊 |
| `merchant-freq-*` | §0.1.5 視窗；寫入 `recordIds` |
| `high-housing-burden` | 維持 `accountScopedRows` 語意 |

`buildHealthScreenData`：**必須** `asOf: input.today ?? new Date()` 傳入 `healthScope`。

預算：在 scope 模組暴露可測的 ownership 判斷（或對 raw→transformed→filter 再算 budget），文件化 pipeline：

```
raw → 排除帳戶 → Health ownership／專案歸屬 → includedProjects → calculateBudgetStatus（index 僅來自此集合）
```

### P0.4 測試與 DoD（P0）

必測（合成資料即可）：

| # | 案例 | 預期 |
|---|------|------|
| 1 | 未來月 | `state=future`，無比較洞察 |
| 2 | 月底最後一天上午 | 仍 `open` |
| 3 | 歷史月 + 當前 asOf | 比較整月，不套今天日號 |
| 4 | MTD + 既有 monthlyCache | 不得回傳整月 cache |
| 5 | 有預算 | 仍有 `living-spend-spike`（條件滿足時） |
| 6 | 個人帳戶付共同開銷 | 不計個人、計共享 |
| 7 | scoped records + 全戶 RecordIndex | **禁止**此用法；測 wrapper 不混入全戶 |
| 8 | 個人 cat-rise ≠ 全戶 includedCategorySpend | 金額不同 |
| 9 | 開月 MTD vs 上月 1～N | 誤觸 spike 的舊行為消失 |
| 10 | 切 ownership 預算限額 | 限額數字不變 |

DoD：§0.1 條件 1～5 滿足；smoke／verify 綠。

---

## P1 — 財務洞察中心

### P1.1 `HealthInsight` 契約

```ts
export type InsightKind =
  | 'category_trend'
  | 'budget'
  | 'cashflow'
  | 'merchant_trend'
  | 'merchant_freq'
  | 'outlier_txn'
  | 'yoy'
  | 'housing'
  | 'other';

export type InsightComparisonMode =
  | 'same-elapsed'
  | 'full-month'
  | 'projected'
  | 'trailing-window';

export type HealthInsight = {
  id: string;
  severity: 'info' | 'warning' | 'danger';
  kind: InsightKind; // 必填
  title: string;
  detail: string;
  impactAmount?: number;
  /** 小數：0.32 = +32%；與 pctChange() 百分點不同 */
  deltaPct?: number | null;
  comparisonMode?: InsightComparisonMode;
  comparisonLabel?: string;
  subjectKey?: string;
  /** TransformedRecord.id；含比較期證據列 */
  recordIds?: string[];
};
```

驗收：所有 production push、測試 literal、fixture、mock、`financialHealthService` re-export 相關處一併補 `kind`（含 `healthDrilldown.test.ts`）。

`buildInsightDrilldown`：有 `recordIds` 則只解析這些 id；並修正分類洞察「只取 targetMonth」的舊行為。

### P1.2A `merchantTrendService`

- **只接受**已 `applyHealthScope` 的 `TransformedRecord[]`（一種口徑）。
- 沿用 `merchantAggregate` 排除：SYSTEM／代付／轉帳、發票號碼、分類後備名（如 `餐飲食品-午餐`）；`extractMerchantName` 分組；`shortenMerchantName` **僅顯示**。
- 欄位：

| 欄位 | 用途 |
|------|------|
| monthSpend／Count／avgTicket | 本月分析窗 |
| avgElapsedSpend／Count／Ticket | 前三個月**相同經過天數**平均 → **唯一** `delta*` 分母 |
| avgFullMonthSpend／… | 完整月水準，只作文案 |
| yearToDateSpend | 當年累積 |
| lowConfidence / isNewMerchant | 見下 |

可信度（鎖定）：

- 至少 **2** 個有消費的歷史完整月才算趨勢；否則 `lowConfidence`，不產 warning 級 percent 洞察。
- 歷史交易過少（建議該商總筆數 &lt; 5）→ 不硬算百分比。
- 前三個月無資料、本月首次 → `isNewMerchant`，`deltaPct=null`，可 info「新出現的商家」，**禁止** Infinity。
- 缺資料 ≠ 當 0 消費去算暴增。

觸發例：elapsed 花費 vs avgElapsed ≥ +30% 且差額 ≥ $500；detail 比較 count vs ticket 誰變化大。

### P1.2B Outlier

- 門檻：`max(歷史同分類中位數 × 3, 1500)`；歷史同條件樣本 **≥ 5** 才判定，否則不產。
- 資本／事件／旅遊（`projectDefinitions`：`owner: capital|event`、`TRAVEL_PROJECT_PATTERN`）：**本月與歷史基準都排除，直接不上榜**（不降 info）。
- 勿假設 `scopedRows` 已帶齊 `excludedProjects`；outlier 自行套用與 health 一致的排除。
- `recordIds: [TransformedRecord.id]`。

### P1.2C YoY／生活支出對三月均

- YoY：目標窗 vs 去年同月對齊窗；最多 3 則。
- 對三月均：用 **elapsed 均** 非 full-month 均（與 D3／商家一致）；與 `living-spend-spike` 同 subject 時留 severity 較高者。

### P1.3 Ranking

```ts
const dedupeKey = insight.subjectKey
  ? `${insight.kind}:${insight.subjectKey}`
  : `${insight.kind}:${insight.id}`;
```

排序：severity → impactAmount → |deltaPct| → id。limit 預設 12。

### P1.4 UI `InsightsSection`

同前：本月值得注意、開月副標、卡片 → `openInsightDrilldown`；不一次塞 achievements／report。

### P1.5 文件

更新 `docs/feature-map/health.md`、`services.md`。

### P1 必測加列

| # | 案例 | 預期 |
|---|------|------|
| 1 | 商家 7 天 vs 前三月同 7 天 | delta 合理，非對整月 |
| 2 | 新商家／零基準 | deltaPct null，無 Infinity |
| 3 | 分類後備名 | 不當成商家 |
| 4 | Outlier 樣本 &lt; 5 | 不警告 |
| 5 | 旅遊／裝潢 | 不上榜 |
| 6 | 多則 cashflow 無 subjectKey | 不去重掉 |
| 7 | recordIds 下鑽 | 開啟正確交易（含比較期） |
| 8 | merchant-freq 下鑽窗 | 與規則 7 日窗一致 |
| 9 | 全／個人／共享 | 比較類洞察金額、%、recordIds 與該 scope 列一致 |

DoD：卡片主路徑；含分類／現金流／商家趨勢／異常／（建議）YoY；verify＋smoke 綠。

---

## Cursor 執行切片（修訂）

| Slice | 內容 | 原因 | 狀態 |
|-------|------|------|------|
| **S0** | `MonthState` + monthProgress／analysis／aligned 窗 + score 改接 + 測 | 先固定時間語意 | ✅ |
| **S1** | `aggregateDateWindow`、禁 MTD 讀 cache、asOf 配線、rules scope、Budget 歸屬＋index 對齊、解耦 spike、merchant-freq 窗 | 先讓數字正確 | ✅ |
| **S2** | `HealthInsight` 擴充、全庫 kind、recordIds、drilldown 相容 | 契約 | ✅ |
| **S3** | merchantTrend 同期間＋可信度＋接入 | 依賴正確 scope／窗 | ✅ |
| **S4** | Outlier、YoY、rank／去重 | 統一輸出 | ✅ |
| **S5** | InsightsSection、HealthScreen、feature-map | 最後上畫面 | ✅ |

禁止單 slice 順便做 P2／P3。

---

## 架構接縫

```
AndroMoney CSV → SQLite / records
       ↓
applyHealthScope / getIncomeExpenseRows   ← 唯一 ownership（含專案歸屬）
       ↓
monthProgress + aggregateDateWindow | aggregateMonth(cache 僅整月)
       ↓
evaluateHealthRules → rankInsights → buildHealthDashboard
       ↓
features/health（InsightsSection + healthDrilldown）
```

須防止的三類錯誤：

1. **期間錯誤**：MTD 讀到整月 cache；或歷史月被套上「今天的日號」。  
2. **歸屬錯誤**：帳戶清單過濾破壞專案受益；或 Budget index 混全戶。  
3. **解讀錯誤**：不同長度期間相除；或 32 vs 0.32 混用。

---

## 與後續階段預留（不實作）

| 後續 | 預留 |
|------|------|
| P2 固定支出 | prefs merge `status` on `RecurringCharge` |
| P3 資料品質 | `issueCount`＋`data_quality_prefs.json` |
| P4 目標／現金流 | 新 `services/goals/` |
| P5 MetricDetailSheet | 對齊 drilldown 欄位後再抽共用 |

### 產品決策補註（R3）

- 商家趨勢洞察的 `recordIds`：**僅本月**交易（比較期只作文案／統計）。
- 固定支出 inferred id 含金額中位：金額變動可能失去 prefs；見 [p0-p5-round3-fixes.md](./p0-p5-round3-fixes.md)。


---

## 參考程式（現況）

| 主題 | 路徑 |
|------|------|
| 整月 cache 注入 rules | `financialHealthDashboard.ts` → `monthlyCache` |
| Rules／spike 閘門／merchant-freq | `financialHealthRules.ts` |
| 未滿月僅進分數 | `financialHealthScore.ts` |
| 專案受益 ownership | `financialHealthScope.ts`（`HOUSEHOLD_SHARED_PROJECTS`） |
| 預算 index | `budget/budgetService.ts` `calculateBudgetStatus` |
| pctChange 百分點 | `financialHealthHelpers.ts` |
| 商家排除 | `merchant/merchantAggregate.ts` |
| 專案定義 | `project/projectDefinitions.ts` |
