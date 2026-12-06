# `__tests__/`

單元測試優先**與被測模組共置**：

| 位置 | 放什麼 |
|------|--------|
| `services/<domain>/*.test.ts` | 領域服務 |
| `features/<name>/*.test.ts` | ViewModel／feature 邏輯 |
| `utils/*.test.ts` | 共用工具 |
| `__tests__/fixtures/*.fixture.test.ts` | 依賴本機 `data/AndroMoney.csv` 的整合／分析 |
| `__tests__/performanceBenchmark.test.ts` | 可選完整基準（`RUN_PERF_BENCHMARK=1`）；預設 skip |
| `services/core/ledgerEpoch.behavior.test.ts` | 對帳不迫使重建 index 的行為基準（預設會跑） |

`npm run test:unit` 會忽略 `fixture`／部分本機路徑測試。
