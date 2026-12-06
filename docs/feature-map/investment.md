# 投資（Investment）

## 怎麼進
- 底部 Tab「投資」

## 成功條件
- [ ] 持股與成本來自記帳專案／證券戶規則
- [ ] 股價快取缺失時 UI 降級而非崩潰
- [ ] 備註解析（如 `0050 84.2 500股`）與別名（元大台灣50）正確

## 相關模組
- Feature 包：`features/investment/`（畫面＋components）
- `services/stockTradeService.ts`、`services/portfolioService.ts`
- `viewModels/investmentViewModel.ts`
- 路由薄殼：`app/(tabs)/investment.tsx`
