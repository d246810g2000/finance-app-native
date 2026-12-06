# `app/` — 路由殼（Expo Router）

這裡**不是**放業務功能的地方。檔案路徑 = URL；內容應是薄 re-export 或 Provider／Stack 配線。

## 怎麼讀這個目錄

```
app/
  _layout.tsx           Root：Providers + Stack
  (tabs)/               底部 Tab（含隱藏 tab）
    _layout.tsx         → features/shell（Tab 殼）
    *.tsx               → features/<name> Screen
  travel/[name].tsx     Stack 全頁明細 → features/travel/TravelDetailRoute
```

## 常見疑問

### 為什麼有 `app/travel/` 又有 `app/(tabs)/travel.tsx`？

| 檔案 | URL | 用途 |
|------|-----|------|
| `(tabs)/travel.tsx` | `/travel` | 旅遊**列表**（Tab） |
| `travel/[name].tsx` | `/travel/251003-東京` | 旅遊**明細**（Stack，可滑回） |

明細若放進 `(tabs)` 會變成另一個 Tab 或無法正確 push stack，所以掛在根 Stack。  
實作都在 `features/travel/`；此處只有一行 `export`。

### 為什麼 records／upload 也在 `(tabs)/`？

它們是**隱藏 Tab**（`href: null`），從漢堡選單進入，但要共用 Tab header／safe area。  
不是「放錯資料夾」，是導航共用 chrome 的取捨。

### 新頁面加在哪？

1. 先做 `features/<name>/`  
2. 需要 URL → 在 `app/` 加薄檔並在 `_layout` 註冊 Stack／Tab  
3. 只需 Modal → **不要**加 `app/` 檔，從 shell／畫面開啟即可  

完整契約見 [docs/architecture.md](../docs/architecture.md)。
