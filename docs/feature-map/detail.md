# 交易明細（Detail）

## 怎麼進
- 各分析頁點 KPI／列／下鑽 → `DetailModal`／`DetailModalHost`（**無獨立 URL**）
- 常見宿主：總覽、預算、專案、商家、記錄、健檢

## 成功條件
- [ ] 標題與筆數對應當下篩選；可排序／捲動
- [ ] 關閉後不殘留遮罩；再開是新資料
- [ ] 金額為 TWD 換匯後結果（`convertAmountToTwd`）

## 相關模組
- Feature：`features/detail/`
- Hook：`hooks/useDetailModal.ts`
- 健檢下鑽：`features/health/healthDrilldown.ts`
