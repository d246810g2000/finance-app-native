# v1 上線前驗收（約 10 分鐘）

機械閘先過：`npm run smoke`。再用真機／APK 走一遍。

## 必過

- [ ] 匯入 AndroMoney CSV（Big5／UTF-8）成功，合併後筆數合理
- [ ] 相同 CSV 再同步為 0 變動；有刪除時出現預覽並需確認
- [ ] 總覽：本期收支／資產非荒謬 $0；切個人／共用 scope 數字會變
- [ ] 點帳戶開明細；列表可捲；關閉不殘留
- [ ] 漢堡 → 資料管理／設定／搜尋／帳戶對照 Modal 可開可關
- [ ] 健檢／預算／投資／專案 Tab 可進、不白屏、不崩
- [ ] 對帳標記可改、同步後仍在，且重開 App 仍在（若有信用卡帳戶）
- [ ] AI 助手不出現逐筆交易備註（只彙總）
- [ ] （可選）`maestro test maestro/import-smoke.yaml` 走到匯入畫面

## 發布衛生

- [ ] 未提交 `data/`、`.env*.local`、`credentials/`
- [ ] 分享 APK 前輪替 `EXPO_PUBLIC_GROQ_API_KEY`（會內嵌 bundle）
- [ ] keystore 已備份（遺失無法覆蓋安裝舊包）

## 可延後（v1.1）

- Maestro 裝置 CI、列表再精修
