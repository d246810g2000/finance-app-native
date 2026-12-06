# 總覽（Dashboard）

## 怎麼進
- 底部 Tab「總覽」（薄路由 `app/(tabs)/index.tsx` → `features/dashboard`）

## 使用者在做什麼
看本期（個人／共用 scope）收支、儲蓄率、資產概況；點帳戶看明細與趨勢。

## 成功條件
- [ ] KPI 與帳戶合計一致（有 snapshot 用 snapshot；缺月末 snapshot 時 fallback 最後帳戶餘額，不可顯示 $0 假值）
- [ ] Scope 切換後數字重算
- [ ] 帳戶明細 sheet 可滑關閉；金額含外幣換匯

## 相關模組
- `features/dashboard/`（畫面與元件）
- `features/account/`（帳戶明細／帳戶顯示設定）
- `viewModels/dashboardViewModel.ts`、`viewModels/assetViewModel.ts`
- `services/aggregationService.ts`、`services/netWorthService.ts`
