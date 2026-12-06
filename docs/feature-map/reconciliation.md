# 對帳／信用卡（Reconciliation）

## 怎麼進
- 帳戶明細（信用卡）→「對帳」
- 漢堡選單 → 信用卡管理 → 開對帳

## 成功條件
- [ ] 帳單期切換正確；滑動可標記已對帳
- [ ] 重開 App 後 `isReconciled` 仍在
- [ ] 結帳日／群組設定可存

## 相關模組
- Feature：`features/reconciliation/`
- `services/reconciliation/reconciliationService.ts`、`services/reconciliation/creditCardSettingsService.ts`
- 入口：`app/(tabs)/_layout.tsx`（lazy Modal）、漢堡選單
