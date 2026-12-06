# 財務健檢（Health）

## 怎麼進
- 底部 Tab「健檢」

## 成功條件
- [ ] 月切換與個人／共用 scope 影響 KPI
- [ ] 點 KPI／洞察開 drilldown 明細（`features/health/healthDrilldown.ts`）
- [ ] Sankey 與現金流分類一致

## 相關模組
- Feature 包：`features/health/`（畫面、drilldown、components）
- 領域：`services/health/*`（types／scope／helpers／aggregate／sankey／service、cashFlow、recurring、advance、dataQuality）
- 路由薄殼：`app/(tabs)/health.tsx`
