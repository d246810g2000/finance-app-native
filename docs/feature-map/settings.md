# 系統設定（Settings）

## 怎麼進
- 漢堡選單 → 設定（`SettingsModal`，無獨立 URL）

## 成功條件
- [ ] 主題（亮／暗／跟隨系統）可切換並持久化
- [ ] 預算常駐通知開關僅在支援的原生建置生效（Expo Go 不可用）
- [ ] 關閉後設定已寫入；重開 App 仍在

## 相關模組
- Feature：`features/settings/SettingsModal.tsx`
- `context/ThemeContext`、`services/platform/notificationService.ts`
- 入口：`features/shell/components/HamburgerMenu.tsx`
