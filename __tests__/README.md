# `__tests__/`

單元測試優先**與被測模組共置**：

| 位置 | 放什麼 |
|------|--------|
| `services/<domain>/*.test.ts` | 領域服務 |
| `features/<name>/*.test.ts` | ViewModel／feature 邏輯 |
| `utils/*.test.ts` | 共用工具 |
| `__tests__/fixtures/*.fixture.test.ts` | 依賴本機 `data/AndroMoney.csv` 的整合／分析 |
| `__tests__/performanceBenchmark.test.ts` | 效能煙霧（可選、略過於 `test:unit`） |

`npm run test:unit` 會忽略 `fixture`／部分本機路徑測試。
