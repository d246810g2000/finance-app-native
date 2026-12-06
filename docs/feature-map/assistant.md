# AI 助手（Assistant）

## 怎麼進
- 漢堡選單 → 助手（隱藏 tab）

## 成功條件
- [ ] Prompt 只含彙總（月度／分類／商家／帳戶／投資成本／資料品質），**無逐筆交易或備註**
- [ ] 數字由 TypeScript 算；模型只能引用 context 內值
- [ ] token 過大時 `minimal` profile 重試

## 相關模組
- `features/assistant/`（薄路由 `app/(tabs)/assistant.tsx`）
- `services/ai/*`
