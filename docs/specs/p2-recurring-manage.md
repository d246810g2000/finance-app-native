# P2 固定支出管理（精簡規格）

基準：`e34710f` 之後。不改 AndroMoney 交易；狀態存 App prefs。

## 目標

把「固定扣款偵測器」升級為可確認／忽略／停用的管理中心；預估月／年固定支出；金額變動提示。

## 決策

| 項目 | 選擇 |
|------|------|
| 狀態 | `confirmed`／`pending`／`ignored`／`stopped` |
| 預設 | Periodic → `confirmed`；推斷 → `pending`（無 prefs 時） |
| 即將扣款 | 排除 `ignored`／`stopped` |
| 列表預覽 | 只顯示 `confirmed`＋`pending` |
| 儲存 | `recurring_prefs.json` via `jsonFileStore`；mutation 經 FinanceContext |
| 不做 | 宣稱可取消訂閱、改 CSV、複雜季繳推斷擴充 |

## 切片

1. prefs service + merge／annualCost／amountChanged + 測  
2. Context 配線 + upcoming／dashboard 過濾  
3. RecurringManageSheet UI + feature-map  
