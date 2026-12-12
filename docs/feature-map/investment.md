# 投資（Investment）

## 怎麼進
- 底部 Tab「投資」

## 成功條件
- [x] 持股與成本來自記帳專案／證券戶規則（P6.1 FIFO 批次）
- [x] 股價快取缺失時 UI 降級而非崩潰（P6.2）
- [x] 報價 per-symbol 記錄失敗原因與時間；缺價、過期、同步失敗分開顯示
- [x] 回到投資頁或帳本變更時自動重試缺價／失敗股票，當日已成功者不重打 API
- [x] 總市值統一為「有報價市值 + 缺價成本」，首頁卡、庫存表、持股明細與健檢淨資產同口徑
- [x] 備註解析（如 `0050 84.2 500股`）與別名（元大台灣50）正確
- [x] 同一標的以代號優先配對，名稱僅作 fallback；個人／共享／帳戶分開計算
- [x] 賣出以 FIFO 實際消耗成本計算已實現損益；備註成本價僅作核對並列差異
- [x] 超額賣出／缺買進批次產生資料品質問題，不靜默忽略
- [x] 配對問題可在「資料狀態 → 配對異常」查看，賣出明細顯示未配對股數

## 模組契約
- `buildPortfolio()` 回傳 `qualityIssues`：
  - `unmatched_sell`：超額賣出／找不到買進批次，附 `unmatchedShares`
  - `cost_price_mismatch`：備註成本價與 FIFO 配對成本差異，附 `expectedCost`／`noteCost`／`difference`
  - `missing_buy_price`／`missing_sell_price`：成交缺價，不建立錯誤批次
- `StockRealizedTrade`：`matchedCost`、`unmatchedShares`、`saleProceeds` 與 `pnl` 同口徑。
- `CurrentHolding`：
  - `pricedMarketValue` + `unpricedCost` = `valuation`（UI 總市值）
  - `pricedCost` 是未實現報酬率分母；`fullyPriced` 標示是否所有股數都有報價
- `stockPriceService`：
  - `StockPriceMeta`：`lastAttemptAt`／`lastSuccessAt`／`lastQuoteDate`／`lastError`／`failureCount`
  - `getSymbolsNeedingSync()` 只重試缺價、失敗或今天尚未嘗試的股票；投資頁每次取得焦點會自動再檢查一次
  - `summarizeQuoteFreshness()` 回傳缺價、過期、失敗與失敗訊息

## 相關模組
- Feature 包：`features/investment/`（畫面＋components＋viewModels＋`investmentFormat`）
- 領域：`services/investment/`（持股、股價、估值、時間線）
- 路由薄殼：`app/(tabs)/investment.tsx`
