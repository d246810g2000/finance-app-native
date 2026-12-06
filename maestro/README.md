# Maestro 裝置煙霧（可選）

機械閘用 `npm run smoke`／`npm run verify`。這裡是**真實裝置／模擬器**上的 UI 煙霧，關閉驗證迴路的最後一哩。

## 前置

```bash
# macOS
brew tap mobile-dev-inc/tap
brew install maestro
```

需已安裝 App（`npm run ios` 或 `npm run android`／APK），並能啟動 `finance-app-native`。

## 執行

```bash
maestro test maestro/smoke.yaml
```

## 流程意圖（smoke.yaml）

1. 啟動 App  
2. 看到總覽 Tab  
3. 切到健檢 Tab  
4. （可選）開漢堡選單進匯入  

選擇器優先用可讀的文案／accessibility label；UI 文案變更時同步改 yaml。

未裝 Maestro 時可略過；CI 預設只跑 `npm run verify`／`npm run smoke`（不含裝置）。
