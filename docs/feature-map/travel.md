# 旅遊（Travel）

## 怎麼進
- 底部 Tab「旅遊」→ 列表（`app/(tabs)/travel.tsx`）
- 點專案 → Stack 明細 `/travel/[name]`（`app/travel/[name].tsx` → `TravelDetailRoute`）
- **為何兩個 app 路徑**：列表是 Tab；明細是根 Stack 全頁。見 [architecture.md](../architecture.md)。

## 成功條件
- [ ] 僅旅遊專案；年度篩選正確
- [ ] 日明細金額加總與概覽一致

## 相關模組
- Feature：`features/travel/`（列表、明細路由、story）
- Service：`services/travel/travelAggregate.ts`
- 薄路由：`app/(tabs)/travel.tsx`、`app/travel/[name].tsx`
