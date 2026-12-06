# 帳戶（Account）

## 怎麼進
- 總覽 → 點帳戶列 → **帳戶明細 Stack**（`/account/:name` → `AccountDetailRoute`）
- 總覽 → 帳戶設定 → **顯示／隱藏帳戶**（`AccountSettingsModal`）
- 漢堡 → 帳戶對照；或匯入後有未對應帳戶 → **帳戶對照**（`AccountMappingModal`）

## 成功條件
- [ ] 帳戶明細顯示該帳戶區間交易與摘要；信用卡可進對帳 Stack
- [ ] 隱藏帳戶後總覽／健檢口徑不再計入
- [ ] 對照個人／共享與分類後，資產樹歸類正確

## 相關模組
- Feature：`features/account/`（`AccountDetailRoute`、`accountRoutes.ts`）
- 路由：`app/account/[name].tsx`（薄 re-export）
- `services/account/accountConfigService.ts`、`services/core/attribution.ts`
- 宿主：`features/dashboard/`、`features/shell/`、`features/upload/`
