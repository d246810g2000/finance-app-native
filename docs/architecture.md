# 架構地圖（給開發者／AI agent）

本文件是 **repo 導航契約**：先讀這份，再改碼。細節表面見 [feature-map](./feature-map/README.md)；該 import 哪個 service 見 [services.md](./feature-map/services.md)。

## 一句話

| 問 | 答 |
|----|----|
| URL／導航在哪？ | `app/`（**只准薄 re-export／配線**） |
| 畫面與該頁邏輯在哪？ | `features/<name>/` |
| 可單測的領域算法在哪？ | `services/<domain>/` |
| 寫入資料在哪？ | 只經 `context/FinanceContext` → `services/persistence/` |
| 跨頁按鈕／表頭？ | `components/ui`、`components/layout` |

**同名資料夾不是重複**：`app/travel`（路由）≠ `features/travel`（UI）≠ `services/travel`（聚合）。

---

## 分層（由外到內）

```
使用者
  ↓
app/                 Expo Router 檔案即路由（薄殼）
  ↓ re-export
features/<surface>/  Screen、components、*ViewModel（功能共置）
  ↓ 呼叫
services/<domain>/   純函式／領域服務（無 UI、可 Jest）
  ↓ 讀寫（僅 Context）
services/persistence + SQLite / JSON
```

禁止：
- UI／feature 直接 `import` `expo-sqlite` 或 `services/persistence/*`
- `import financeService`（已刪）
- 在 `app/` 寫商業邏輯或大段 JSX（Tab 殼除外，且已抽到 `features/shell`）

---

## 路由樹（為什麼有 `app/travel/`？）

Expo Router = **檔案路徑即 URL**。

```
app/
  _layout.tsx              # Root Stack + Providers
  (tabs)/                  # 底部 Tab 群（括號 = URL 不出現 "(tabs)"）
    _layout.tsx            # → features/shell/TabLayout（薄 re-export）
    index.tsx              # /          總覽 Tab
    budget.tsx             # /budget
    health.tsx             # /health
    project.tsx            # /project
    travel.tsx             # /travel     列表 Tab
    investment.tsx         # /investment
    records.tsx            # 隱藏 Tab（href: null；漢堡選單進）
    upload.tsx             # 隱藏 Tab
    merchant.tsx           # 隱藏 Tab
    assistant.tsx          # 隱藏 Tab
  travel/
    [name].tsx             # /travel/:name  Stack 明細（非 Tab）
```

| 類型 | 例子 | 為何這樣放 |
|------|------|------------|
| **可見 Tab** | 總覽／預算／健檢／專案／旅遊／投資 | `(tabs)/` + `href` 預設顯示 |
| **隱藏 Tab** | 明細／匯入／商家／助手 | 仍在 `(tabs)/` 以共用 chrome；`href: null`；漢堡選單開啟 |
| **Stack 全頁** | 旅遊 `/travel/[name]`、帳戶 `/account/[name]`、對帳 `/reconciliation/[card]` | 不能當 Tab；在根 Stack |
| **Feature Modal** | 設定、搜尋、信用卡管理、帳戶對照 | **沒有**對應 `app/` 檔；由 shell／畫面內掛載 |

因此：`app/travel/`、`app/account/`、`app/reconciliation/` **必須存在**才能有對應 URL；檔案應永遠是一行 re-export。

---

## Feature 包慣例（`features/<name>/`）

```
features/<name>/
  index.ts                 # 對外出口（通常 Screen／Modal）
  <Name>Screen.tsx         # 或 *Modal.tsx / *Route.tsx
  components/              # 僅此 feature 使用
  *ViewModel.ts            # 可選；畫面聚合（非 services 純邏輯）
```

| Feature | 表面類型 | 主要入口 |
|---------|----------|----------|
| `shell` | Tab 殼／漢堡選單 | `app/(tabs)/_layout` |
| `dashboard` | 可見 Tab | `app/(tabs)/index` |
| `budget` | 可見 Tab | `app/(tabs)/budget` |
| `health` | 可見 Tab | `app/(tabs)/health` |
| `project` | 可見 Tab | `app/(tabs)/project` |
| `travel` | 可見 Tab + Stack 明細 | `(tabs)/travel`、`travel/[name]` |
| `investment` | 可見 Tab | `app/(tabs)/investment` |
| `records` | 隱藏 Tab | 漢堡 → 明細 |
| `upload` | 隱藏 Tab | 漢堡 → 匯入 |
| `merchant` | 隱藏 Tab | 漢堡 → 商家 |
| `assistant` | 隱藏 Tab | 漢堡 → 助手 |
| `search` | Modal | 漢堡 → 搜尋 |
| `settings` | Modal | 漢堡 → 設定 |
| `account` | Modal | 總覽點帳戶／設定 |
| `detail` | Modal | 各頁開交易明細 |
| `reconciliation` | Modal | 帳戶／漢堡 → 對帳 |

新功能：**先加 `features/<name>/` + feature-map 一頁**，再決定要薄路由還是 Modal。

---

## Services 領域（`services/<domain>/`）

根層**不應再有**零散 `.ts`；一律進領域目錄：

| 目錄 | 放什麼 |
|------|--------|
| `core/` | RecordIndex、rawRecord 消毒、parsing、attribution |
| `persistence/` | SQLite／JSON（僅 Context） |
| `records/` | CSV 匯入、transform、稽核、同步、匯出 |
| `ledger/` | 聚合、月份帳本、收入口徑、淨資產、異常／負擔 |
| `health/` | 健檢分數／Sankey／口徑／資料品質／代墊 |
| `investment/` | 持股、股價、估值、時間線 |
| `project/` | 專案定義、生命週期 |
| `travel/` | 旅遊專案聚合 |
| `merchant/` | 商家／品項聚合 |
| `budget/` | 預算規則與狀態 |
| `goals/` | 財務目標與假設制現金流（不改帳本） |
| `reconciliation/` | 對帳、信用卡結帳日 |
| `account/` | 帳戶顯示／對照設定 |
| `platform/` | 通知、Widget |
| `ai/` | 助手後端（只送彙總） |

決策：算法可單測、無 JSX → `services/`；綁定畫面／hooks → `features/`。

---

## 共享核心（刻意留在根或頂層）

| 路徑 | 用途 |
|------|------|
| `types/` | 跨層型別 barrel（`records`／`account`／`budget`／`ledger`／`chart`；`import from '…/types'`） |
| `config/constants.ts` | 帳戶分類、匯率、資產類別 |
| `theme.ts` | M3 視覺 token |
| `context/` | Finance／UI／Theme |
| `hooks/` | 跨 feature hooks |
| `utils/` | 無領域工具（日期格式、haptics） |
| `components/ui` · `layout` | 跨 feature primitive |

測試共置：`services|features|utils` 旁的 `*.test.ts`；需本機 CSV 的整合測放 `__tests__/fixtures/`（見 [`__tests__/README.md`](../__tests__/README.md)）。

---

## Agent 作業順序（建議）

1. `npm run smoke`（或至少 `verify`）確認機械閘  
2. 用 [feature-map](./feature-map/README.md) 鎖定**表面**  
3. 改 `features/<name>/`；算法進對應 `services/<domain>/`  
4. `app/` 只加薄 re-export（若需要新 URL）  
5. 更新 feature-map 該頁「相關模組」一行  
6. 再跑 `npm run smoke`

**跨表面重構／資料正確性修復**：依 [architecture-refactoring-spec.md](./architecture-refactoring-spec.md) 一次只做一個工作項（Phase 1 優先於檔案拆分）。

產品不變式與禁令以 [AGENTS.md](../AGENTS.md) 與 `scripts/check-invariants.mjs` 為準。
