# budget-widget templates

Android Widget 資源模板；由 `plugins/withBudgetWidget.js` 在 prebuild 時複製進 `android/`.

```
layout/     widget_budget_{small,large}.xml
drawable/   背景／進度／圖示
xml/        appwidget-provider info
kotlin/     BudgetWidgetProvider.kt（`{{PACKAGE_NAME}}` 於寫入時替換）
```

修改外觀請改此目錄，不要把大段 XML 再塞回 JS plugin。
