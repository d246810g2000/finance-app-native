# `config/`

靜態設定（非使用者可改的 runtime 設定）：

- `constants.ts` — 匯率、個人／共享帳戶分類、資產類別（`getAssetClass`）

視覺色票在 `theme.ts`（含 `getAssetClassColors`），不經本目錄轉出口。

帳務規則與生命週期仍在 `services/project/`；持久化設定在 `services/account/`／`services/reconciliation/`。
