# P5 MetricDetailSheet（指標可解釋性）

## 目標

健檢每個主要數字可解釋：期間、口徑、公式、排除條件、來源筆數；再決定是否下鑽明細。

## 決策

| 項目 | 選擇 |
|------|------|
| 入口 | 分數五維、KPI、生活／投資結餘、現金結餘率、日均支出 |
| 結構 | `services/health/metricExplain` 組文案；`MetricDetailSheet` 顯示；「查看明細」→既有 `healthDrilldown` + DetailModal |
| 不做 | 重寫規則引擎、跨頁統一 AnalysisLens、Dashboard KPI 本輪不接 |

## 成功條件

- 點分數／KPI 先開說明底頁，不再直接跳明細
- 說明含期間、口徑、公式、排除、筆數
- 有對應交易時可「查看明細」
