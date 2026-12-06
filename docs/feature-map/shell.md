# App 殼（Shell）

## 怎麼進
- 所有 Tab 共用：`app/(tabs)/_layout.tsx` → `features/shell/TabLayout`
- 左上角漢堡選單：`features/shell/HamburgerMenu`

## 使用者在做什麼
切換主要分頁；從選單進匯入、明細、搜尋、設定、對帳管理等隱藏表面。

## 成功條件
- [ ] Tab 切換有觸覺回饋、懶載入非首頁
- [ ] 選單可開設定／帳戶對應／信用卡管理
- [ ] 搜尋套用後導向明細

## 相關模組
- `features/shell/`（`TabLayout`；`components/HamburgerMenu`）
- `components/layout/`（HeaderMenuButton、TabBarIcon、PageChrome…）
- `context/FinanceUIContext`（選單／搜尋／對帳 UI 狀態）
- 選單掛載的 Modal：[settings.md](./settings.md)、[account.md](./account.md)、[search.md](./search.md)、[reconciliation.md](./reconciliation.md)
- 路由契約：[architecture.md](../architecture.md)、[app/README.md](../../app/README.md)
