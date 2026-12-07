# P0～P5 第二輪修正規格

基準：`4cd0f0f` 靜態審查＋主分支交叉核對（2026-12-07）。  
原則：**只修計算／統計／狀態身分／測試**；不擴新功能、不推倒架構、不改 AndroMoney。

每個 Slice：`npm run verify`＋`npm run smoke`；有 CSV 時加 `npm run test:csv`。

---

## 不做

- 新 Tab／新狀態庫／live FX／SQL upsert
- Dashboard KPI 全面接 MetricDetailSheet（可後續）
- 重寫規則引擎

---

## R2.1｜P0 統一口徑（必做）

### A. 預算分數 ownership

| 現況 | 目標 |
|------|------|
| `computeHealthScore` → `calculateBudgetStatus(records, …)` 全戶 | 與規則相同：`filterRawRecordsByHealthOwnership` 後再算；**限額不縮放** |
| `financialHealthDashboard` 成就 `overBudget` 亦全戶 | 同上 |

測：個人 scope 不受共享帳戶超支拖累分數；切 scope 不改 `monthlyLimit`。

### B. MTD 共用分析窗

凡與「本月生活收入／支出」並比的量，開月必須用 `monthAnalysisWindow` 的 `[start,end]`，禁止只 `inMonth` 整月：

| 函式／呼叫 | 修正 |
|------------|------|
| `investmentContribution` | 接受 optional window；score／rules 傳入分析窗 |
| `sumHousingBurdenInMonth` | 同上（含 open 月 fallback 上月時：上月用整月或對齊窗需註明；建議 fallback 仍用上月完整關閉月） |
| 預算警示／分數預算 | scoped raw 再裁到分析窗後呼叫 `calculateBudgetStatus`（不改 Budget 頁整月行為） |
| `comparisonLabel` | 開月預算標 `截至 asOf（MTD）∩ scope` |

測：asOf=月中，月底住房／投資交易不進開月負擔／投入；生活收入與負擔同一截止日。

---

## R2.2｜P1 洞察統計與下鑽（必做）

### A. 商家趨勢

- 近三月均分母**固定為 3**（含 0 元月）：`elapsedSpendSum / 3`
- `evidenceIds`／低可信度筆數：**只計歷史窗**，不含本月
- `lowConfidence`：歷史有消費月數 `< 2` **或** 歷史筆數 `< 5`；歷史月不足 3 個可比月亦低可信
- `isNewMerchant`：區分  
  - `firstSeen`：全歷史（或至少可取範圍）無更早消費  
  - `quiet`：近三月 elapsed 皆 0 但更早有消費 → **不是**新商家，不發「新商家」洞察

### B. 下鑽與排名

- `recordIds` 有給但匹配 0 筆 → 回傳空列表＋「無對應交易」，**禁止**退回本月其他支出
- `rankInsights` 去重同 severity／impact 時比 `|deltaPct|`
- 低儲蓄／生活結餘類：`recordIds` 含收入＋支出證據（若有）

---

## R2.3｜P3 複核身分（必做）

- `untagged:*` 不得只靠分類 label 永久 reviewed  
- 建議：`id` 仍可穩定，但加 `fingerprint`（例如該組 recordId 排序 hash／筆數+金額）；prefs 存 fingerprint，不符則視為 `open`  
- UI／detail 可註「資料已變動，請再檢查」  
- 稽核列若截斷：報告標明「最多 N 筆／實際 M」

---

## R2.4｜P4 預測資料來源（必做）

與首頁日期選擇**解耦**：

1. `startingBalance`：目前時點實際總餘額（非歷史選區期末）  
2. 收入／變動支出：最近 6～12 **完整曆月**月均（帳戶範圍與預測一致）  
3. `confirmedFixedMonthly`：同帳戶範圍的已確認固定  
4. UI 標示：取樣月數、範圍、假設  

目標日期：驗證真實日曆日；`monthsLeft===0` 且未達標 → UI「已到期」。

---

## R2.5｜P2／P5 邊界（可隨後）

- P2：prefs 在重新匯入／recordIds 變動後仍可對上（或文件化 id 穩定策略）＋週期／金額變動測試  
- P5：`sourceCount: number | null`（null＝未提供；0＝零筆），UI 區分

---

## 建議 commit 切片

1. `fix(health): scope budget score and align MTD windows`（R2.1）  
2. `fix(health): merchant trend averages and drilldown fallback`（R2.2）  
3. `fix(health): fingerprint data-quality review prefs`（R2.3）  
4. `fix(dashboard): cashflow forecast from closed months`（R2.4）  
5. `test(health): recurring/goal/metric edge cases`（R2.5）

---

## 完成定義

- 上表必做項有對應單元測  
- `npm run smoke` 綠  
- feature-map／本規格勾選已修項  

## 進度（實作中勾選）

- [x] R2.1 P0 預算 ownership＋MTD  
- [x] R2.2 P1 商家均／下鑽／排名  
- [x] R2.3 P3 複核指紋  
- [x] R2.4 P4 預測完整月＋目標日  
- [x] R2.5 P5 來源筆數 null／0；P2 週期／漲跌／prefs id 穩定與 id 漂移限制  
