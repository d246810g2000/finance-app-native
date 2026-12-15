# 投資（Investment）

## 怎麼進
- 底部 Tab「投資」

## 成功條件
- [x] 持股與成本來自記帳專案／證券戶規則（P6.1 FIFO 批次）
- [x] 股價快取缺失時 UI 降級而非崩潰（P6.2）
- [x] 報價 per-symbol 記錄失敗原因與時間；缺價、過期、同步失敗分開顯示
- [x] 股價回補依最早投資交易日期分批抓取歷史，不再只抓最近 400 天；已回補過的區間以 `backfillFrom` 跳過
- [x] 回到投資頁或帳本變更時自動重試缺價／失敗股票，當日已成功者不重打 API
- [x] 總市值統一為「有報價市值 + 缺價成本」，首頁卡、庫存表、持股明細與健檢淨資產同口徑
- [x] 資產累積曲線以「當時持股 × 當月底前最後收盤」計算，不把最新價套用到歷史月份；時間軸以 `＊` 標示成交價估算、`？` 標示缺價月份
- [x] 資產曲線只補到今天；所選區間終點在未來時不產生沒有資料的月份
- [x] 健檢淨資產用「帳面 + 未實現 + 有報價持股的買進手續費」計算；缺價持倉已以成本計入市值，不再加回其費用
- [x] 5 日／20 日／今年報酬以「基準日持股」計算，期間內加買的股數不套用整段漲幅
- [x] 今年報酬以上一年最後收盤為基準；沒有上一年報價時才退回今年首個交易日
- [x] 今日損益排除當天新買進的股數，不把昨收→今收套在今天的加碼上；報酬率分母只用有昨收的持股，不被缺價股稀釋
- [x] 區間報酬以 Modified Dietz 計算，買入／賣出／股息按時間加權，與已實現／未實現分開；資料只夠畫一個月底點時仍顯示報酬
- [x] 區間報酬期初用起始日前最後收盤、期末用結束日收盤；已對帳賣出採實際淨入帳，FIFO 問題或缺價時標示「估算」
- [x] 股息以實際入帳計損益；`expectedAmount` 保留備註預期，差額過大列為資料品質問題
- [x] 公司配股解析成零成本批次並調整持股；無法解析或屬分割／減資／增資時留在待複核，不臆造股數
- [x] 獨立的手續費／證交稅紀錄依同日同備註配對到交易，多標的備註按各行名稱＋股數指紋配對，買進計入成本、賣出自價金扣除
- [x] 手續費先按付款帳戶的個人／共享歸屬篩選交易；同備註跨多個證券帳戶且無法唯一配對時留在未配對，不按比例猜測
- [x] `理財投資/股票` 費用列以備註價金判斷是資本損失或證交稅／手續費；費用類計入成本，損失不重複列費用
- [x] 賣出備註價金與實際入帳（轉帳＋投資收入−投資支出−手續費）核對，差距過大列為資料品質問題；現金流只在同一歸屬內配對，跨帳戶不重複套用
- [x] 外幣股票成交／股息／手續費以 `convertAmountToTwd` 換成 TWD；未知幣別列為待補且不當成 1:1
- [x] 無法配對的手續費在「資料狀態」揭露筆數與金額，可點開查看日期／帳戶／備註，不默默消失
- [x] 備註解析（如 `0050 84.2 500股`）與別名（元大台灣50）正確
- [x] 同一標的以代號優先配對，名稱僅作 fallback；個人／共享／帳戶分開計算
- [x] 賣出以 FIFO 實際消耗成本計算已實現損益；備註成本價僅作核對並列差異
- [x] 超額賣出／缺買進批次產生資料品質問題，不靜默忽略
- [x] 配對問題可在「資料狀態 → 配對異常」查看，賣出明細顯示未配對股數

## 模組契約
- `buildPortfolio()` 回傳 `qualityIssues`：
  - `unmatched_sell`：超額賣出／找不到買進批次，附 `unmatchedShares`
  - `cost_price_mismatch`：備註成本價與 FIFO 配對成本差異，附 `expectedCost`／`noteCost`／`difference`
  - `dividend_amount_mismatch`：股息入帳與備註預期差異過大（>5% 且 >100 元），股息仍全額計入
  - `sale_proceeds_mismatch`：備註價金（扣費用）與同日同備註實際入帳差異過大（>200 元且 >0.2%）
  - `missing_buy_price`／`missing_sell_price`：成交缺價，不建立錯誤批次
- `StockRealizedTrade`：`matchedCost`、`unmatchedShares`、`saleProceeds` 與 `pnl` 同口徑。
  - 賣出 `saleProceeds` 已扣除分攤手續費；`fee` 為計入的費用
  - 股息 `expectedAmount` 為備註預期（股數 × 每股股利），`pnl` 為實際入帳
- `StockDataResult.fees`：手續費紀錄與交易配對結果
  - 先以「同日 + 正規化備註」配對，再以「同日 + 名稱/股數指紋」配對（`2張` = `2000股`）
  - 有付款帳戶時只配對同歸屬（個人／共享）交易；剩餘交易跨多個證券帳戶則不配對
  - 多行費用依成交金額比例分攤；`matchedTradeIds` 為空表示未配對
  - `理財投資/股票` 費用列：備註價金 ≈ 轉帳＋投資收入時視為稅費並轉成 fee；≈ 兩者扣掉該列時視為資本損失，不列費用
  - 無備註的 `理財投資/股票` 費用列保留為未配對 fee，不再默默忽略
- `StockTrade.cashProceeds`／`cashDifference`：同日同備註、同歸屬的實際入帳與備註價金核對結果；同一備註涉及多個現金帳戶時不配對
- `PortfolioResult`：`corporateActions`（已調整的配股）、`totalFees`（已配對費用）
- `StockPosition.heldBuyFees`：仍留在成本內的買進手續費
  - 買進費從現金扣、未轉入證券戶，但已計入 FIFO 成本；淨資產需加回避免重複扣
  - `InvestmentValuation.heldBuyFees` 為全部持股費用；`pricedHeldBuyFees` 只計有報價持倉，供淨資產加回
  - 部分賣出時按剩餘股數比例遞減
- `CurrentHolding`：
  - `pricedMarketValue` + `unpricedCost` = `valuation`（UI 總市值）
  - `pricedCost` 是未實現報酬率分母；`fullyPriced` 標示是否所有股數都有報價
- `stockPriceService`：
  - `StockPriceMeta`：`lastAttemptAt`／`lastSuccessAt`／`lastQuoteDate`／`lastError`／`failureCount`
  - `getSymbolsNeedingSync()` 只重試缺價、失敗或今天尚未嘗試的股票；投資頁每次取得焦點會自動再檢查一次
  - `summarizeQuoteFreshness()` 回傳缺價、過期、失敗與失敗訊息
  - `getQuoteOnOrBefore()` 取指定日期前最後收盤，供歷史月底估值使用
  - `syncStockPrices(..., { earliestDate })` 從最早交易日起以 `chunkDays` 分批回補；`StockPriceMeta.backfillFrom` 記錄已請求的最早日期
- `computeInvestmentAssetTimeline(trades, latestQuotes, throughDate, priceCache)`：
  - 先排除 `throughDate` 之後的交易，再逐月累積持股
  - 每月以月底前最後收盤估值；最後一個月以 `throughDate` 為上限
  - 無歷史報價的舊月份退回該月最後成交價，不用最新價回推
  - `source`：`close`（實際收盤）／`estimate`（成交價估算）／`missing`（缺價未計入）
- `computePortfolioPeriodReturn()`：
  - Modified Dietz：`(期末 − 期初 − 淨現金流) ÷ (期初 + 時間加權現金流)`
  - 買入為投入（含手續費）、賣出為提領（已對帳時用 `cashProceeds`，否則備註價金扣手續費）、股息為提領；期末日超過今天以今天計
  - 期初為 `startDate` 前持股，以起始日前最後收盤估值；期末為 `endDate` 當日（含）持股；缺價以成本計
  - `qualityIssueCount` 來自期間內 FIFO 檢查；`estimated` 在缺價或品質問題時為 true，UI 顯示「估算」
- `buildInvestmentPerformanceViewModel({ trades })`：
  - 以基準日收盤回推當時持股；期間內新買的股數只計入現值，不計入漲跌
  - YTD 用上一年最後收盤，缺資料才退回今年首個交易日
- `buildPortfolioInsights(..., previousSharesById)`：今日損益用昨收時持股，排除當天新買股數

## 相關模組
- Feature 包：`features/investment/`（畫面＋components＋viewModels＋`investmentFormat`）
- 領域：`services/investment/`（持股、股價、估值、時間線）
- 路由薄殼：`app/(tabs)/investment.tsx`
