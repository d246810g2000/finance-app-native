# P0～P5 第三輪小修

基準：`f64acc8` 審查（2026-12-08）。只修缺口；不開 P6、不重設計。

| 優先 | 項 | 目標 |
|------|----|------|
| 1 | P0 | KPI／比較用 MTD 分析窗；分數預估支出仍可外推；成就僅關閉月解鎖 |
| 2 | P4 | Forecast Scope＝`accountFilter`＋`excludedAccounts` 貫穿淨資產／月均／固定支出 |
| 3 | P3 | Fingerprint＝交易內容摘要（短 hash），金額等變更也重開 |
| 4 | P5 | `sourceCount` 一律 `?? null`，禁 `?? 0` |
| 5 | 文件 | P1 下鑽僅本月；P2 inferred id 含金額＝已知限制／決策 |

## 產品決策（文件化）

| 項 | 決策 |
|----|------|
| P1 商家趨勢 `recordIds` | **刻意只含本月**交易供下鑽；比較期僅用於統計，不塞進明細列表 |
| P2 inferred `charge.id` | 目前 `inferred:商家::中位金額`；金額中位變動會丟 prefs——**已知限制**。後續若改「同商家身分＋金額變動提醒」另開切片 |

完成：`npm run smoke` 綠。
