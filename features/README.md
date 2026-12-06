# `features/` — 功能共置

每個資料夾 = 一個**使用者可感知的表面**（Lauren Tan feature package）。

## 標準形狀

```
features/<name>/
  index.ts              # export Screen / Modal
  <Name>Screen.tsx      # 或 *Modal / *Route（對外入口）
  components/           # 僅本 feature 的子元件
  *ViewModel.ts         # 可選：畫面聚合
  *.test.ts             # 可選：與 ViewModel 共置
```

子元件勿堆在 feature 根層（例如 `DrumDatePicker`、`UploadSection`、`HamburgerMenu` 應在 `components/`）。
對帳等「只有 Modal」的表面：根層保留薄 re-export，實作可在 `components/`。
Shell：`TabLayout` 留在根當入口；選單等 UI 進 `components/`。

## 放這裡 vs `services/`

| 放 `features/` | 放 `services/<domain>/` |
|----------------|-------------------------|
| JSX、導航、theme hooks | 純函式、可 Jest |
| 該頁專用子元件 | 多頁共用算法 |
| 開啟 Modal／組成畫面 | 匯入、聚合、健檢計算 |

## 表面一覽（細節 → feature-map）

見 [docs/feature-map/README.md](../docs/feature-map/README.md) 與 [docs/architecture.md](../docs/architecture.md)。

新增表面時：建本目錄 + feature-map 一頁 +（若需 URL）`app/` 薄路由。
