# 匯入（Upload）

## 怎麼進
- 漢堡選單 → 匯入（隱藏 tab `app/(tabs)/upload.tsx`）

## 使用者在做什麼
從 AndroMoney 匯出 CSV，匯入本 App 做審視。支援 Big5。

## 成功條件
- [ ] 選檔後 `analyzeImport` 報告可讀（可匯入列、需複核提示）
- [ ] **完整快照同步**：依 UID 新增／更新／刪除；相同 CSV 再同步為 0 變動
- [ ] 缺 UID／重複 UID 時中止同步，不改本機資料
- [ ] 保留本機 `isReconciled`（CSV 不可覆蓋）
- [ ] 不把真實 CSV 提交進 git（`data/` gitignore）

## 相關模組
- Feature 包：`features/upload/`（`UploadScreen`、`UploadSection`）
- `services/records/csvImportService.ts`、`services/records/androMoneyCsvExport.ts`
- 路由薄殼：`app/(tabs)/upload.tsx`
