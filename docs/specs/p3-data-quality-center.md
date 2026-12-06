# P3 資料品質中心（精簡規格）

## 目標

統合重複候選、未標專案、稽核建議；區分「需複核」與「資訊提示」；複核狀態存 App prefs，不改 AndroMoney。

## 決策

| 項目 | 選擇 |
|------|------|
| 需複核 | 重複組、未標專案（分桶）、稽核 high／medium |
| 資訊提示 | 缺時間、未來日、非 TWD、商家欄空白（不強制當問題） |
| 狀態 | `open`／`reviewed`／`ignored` |
| issueCount | 僅「需複核」且狀態仍為 open |
| 儲存 | `data_quality_prefs.json`；mutation 經 FinanceContext |

## 不做

批次改歷史交易、擴多幣別產品、把 info 全塞進警示。
