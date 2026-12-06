# 總覽（Dashboard）

## 怎麼進
- 底部 Tab「總覽」（薄路由 `app/(tabs)/index.tsx` → `features/dashboard`）

## 使用者在做什麼
看本期（個人／共用 scope）收支、儲蓄率、資產概況；點帳戶看明細與趨勢；維護財務目標；在資產趨勢看假設制六個月現金流。

## 成功條件
- [ ] KPI 與帳戶合計一致（有 snapshot 用 snapshot；缺月末 snapshot 時 fallback 最後帳戶餘額，不可顯示 $0 假值）
- [ ] Scope 切換後數字重算
- [ ] 帳戶明細 sheet 可滑關閉；金額含外幣換匯
- [ ] 財務目標可新增／編輯／刪除；建議每月存款依目標日估算
- [ ] 資產趨勢 sheet 顯示六個月假設現金流（日常均＋已確認固定支出）

## 相關模組
- `features/dashboard/`（畫面、元件、`dashboardViewModel`／`assetViewModel`、Goals*）
- `features/account/`（帳戶明細／帳戶顯示設定）
- `services/ledger/aggregationService.ts`、`services/ledger/netWorthService.ts`
- `services/goals/`（目標 prefs、現金流假設）
