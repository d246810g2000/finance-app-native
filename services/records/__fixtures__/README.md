# Anonymized AndroMoney CSV fixtures

合成／匿名樣本，**不含私人消費細節**，可提交 git 供 CI 驗證 Parser／快照同步。

| 檔案 | 編碼 | 涵蓋 |
|------|------|------|
| `androMoney.anonymized.csv` | UTF-8 | SYSTEM、多行備註、逗號／引號、JPY／MYR、旅遊專案 |
| `androMoney.anonymized.big5.csv` | Big5 | 同上內容 |

真實帳本請放本機 `data/AndroMoney.csv`（gitignore），用 `npm run test:csv`。
