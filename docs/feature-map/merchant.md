# 商家消費（Merchant）

## 怎麼進
- 漢堡選單 → 商家消費（隱藏 tab；薄路由 `app/(tabs)/merchant.tsx` → `features/merchant`）

## 使用者在做什麼
依區間看商家／發票品項花費排行與平均單筆。

## 成功條件
- [ ] 商家／品項分頁可切換；排序合理
- [ ] 點列可開明細；金額為 TWD

## 相關模組
- Feature：`features/merchant/`
- `services/merchant/merchantAggregate.ts`、`services/merchant/merchantParse.ts`
