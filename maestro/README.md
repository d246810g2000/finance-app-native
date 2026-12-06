# Maestro 裝置煙霧（可選）

機械閘用 `npm run smoke`／`npm run verify`。這裡是**真實裝置／模擬器**上的 UI 煙霧，關閉驗證迴路的最後一哩。

## 前置

```bash
# macOS
brew tap mobile-dev-inc/tap
brew install maestro
```

需已安裝 App（`npm run ios` 或 `npm run android`／APK），並能啟動 `finance-app-native`。

正式 APK／開發 build 請把 yaml 內 `appId` 改成實際 `applicationId`（Expo Go 預設為 `host.exp.Exponent`）。

## 執行

```bash
maestro test maestro/smoke.yaml
maestro test maestro/import-smoke.yaml
```

## 流程意圖

### `smoke.yaml`

1. 啟動 App  
2. 看到資產 Tab  
3. 切到健檢 Tab  
4. 開漢堡選單 → 資料管理 → 看到「選擇 CSV」

### `import-smoke.yaml`

1. 漢堡 → 資料管理  
2. 確認選檔、UTF-8／Big-5 編碼切換、同步按鈕可見  
3. 切換編碼控件（不觸發系統檔案選擇器）

選擇器優先用 `testID`（`header-menu`、`menu-upload`、`upload-*`）；文案變更時同步改 yaml。

## 手動清單（檔案選擇器無法穩定自動化）

在真機／模擬器上再確認：

- [ ] UTF-8 CSV 選檔後可同步；筆數合理  
- [ ] Big-5 CSV 選檔後可同步（必要時切編碼）  
- [ ] 相同 CSV 再同步為 0 變動（不重建 ledger）  
- [ ] 有刪除時出現預覽並需確認  
- [ ] 對帳標記在同步後仍保留  

本機數千筆量測（無 UI）：`npm run test:csv`（需 `data/AndroMoney.csv`）。

未裝 Maestro 時可略過；CI 預設只跑 `npm run verify`／`npm run smoke`（不含裝置）。
