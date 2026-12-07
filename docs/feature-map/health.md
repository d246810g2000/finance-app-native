# 財務健檢（Health）

## 怎麼進
- 底部 Tab「健檢」

## 成功條件
- [ ] 月切換與個人／共用 scope 影響 KPI **與比較類洞察**（同一 ownership）
- [ ] 未結束月份的跨月比較為「同經過天數」或明確標示推估（見洞察 `comparisonLabel`）
- [ ] 「本月值得注意」列出可排序洞察；點卡片開 drilldown（交易／計算依據）
- [ ] 固定支出可確認／忽略／停用；即將扣款不含已忽略／已停止；狀態不寫回 AndroMoney
- [ ] 資料品質中心：重複／未標／稽核可複核；資訊提示與需複核分開；prefs 不改帳本
- [ ] Sankey 與現金流分類一致
- [ ] KPI／分數／生活投資結餘／結餘率／日均：先開 MetricDetailSheet（期間・口徑・公式・排除・筆數），再可選查看明細

## 相關模組
- Feature 包：`features/health/`（畫面、drilldown、`InsightsSection`、`MetricDetailSheet`、components）
- 領域：`services/health/*`（types／scope／monthProgress／aggregateDateWindow／rules／ranking／outlier、metricExplain、cashFlow、recurring、advance、dataQuality）
- 商家趨勢：`services/merchant/merchantTrendService.ts`
- 路由薄殼：`app/(tabs)/health.tsx`
- 實作規格：[docs/specs/p0-p1-insights-center.md](../specs/p0-p1-insights-center.md)、[docs/specs/p5-metric-detail-sheet.md](../specs/p5-metric-detail-sheet.md)、[docs/specs/p0-p5-round2-fixes.md](../specs/p0-p5-round2-fixes.md)、[docs/specs/p0-p5-round3-fixes.md](../specs/p0-p5-round3-fixes.md)
