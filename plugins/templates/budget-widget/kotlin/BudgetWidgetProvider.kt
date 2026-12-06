package {{PACKAGE_NAME}}

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews
import android.content.SharedPreferences
import android.content.ComponentName
import android.app.PendingIntent
import android.content.Intent

abstract class BaseBudgetWidgetProvider(private val layoutResId: Int) : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action
        if (action == "com.anonymous.financeappnative.ACTION_PREV_MONTH" || action == "com.anonymous.financeappnative.ACTION_NEXT_MONTH") {
            val prefs = context.getSharedPreferences("budget_widget_data", Context.MODE_PRIVATE)
            val currentOffset = prefs.getInt("viewedMonthOffset", 0)
            val minOffset = prefs.getInt("minMonthOffset", -12)
            val maxOffset = prefs.getInt("maxMonthOffset", 12)
            val newOffset = if (action == "com.anonymous.financeappnative.ACTION_PREV_MONTH") {
                Math.max(minOffset, currentOffset - 1)
            } else {
                Math.min(maxOffset, currentOffset + 1)
            }
            prefs.edit().putInt("viewedMonthOffset", newOffset).apply()
            updateAllWidgets(context)
        }
    }

    fun updateWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
        val prefs = context.getSharedPreferences("budget_widget_data", Context.MODE_PRIVATE)
        val minOffset = prefs.getInt("minMonthOffset", -12)
        val maxOffset = prefs.getInt("maxMonthOffset", 12)
        var offset = prefs.getInt("viewedMonthOffset", 0)
        if (offset < minOffset || offset > maxOffset) {
            offset = offset.coerceIn(minOffset, maxOffset)
            prefs.edit().putInt("viewedMonthOffset", offset).apply()
        }
        val prefix = if (offset == 0) "m0_" else "m${offset}_"

        val dailyBudget = prefs.getInt("${prefix}dailyBudget", 0)
        val dailySpent = prefs.getInt("${prefix}dailySpent", 0)
        val dailyRemaining = prefs.getInt("${prefix}dailyRemaining", 0)
        val dailyAllowance = prefs.getInt("${prefix}dailyAllowance", 0)
        val dailyPercent = prefs.getInt("${prefix}dailyPercent", 0)
        val isDailyOver = prefs.getBoolean("${prefix}isDailyOver", false)
        
        val fixedSpent = prefs.getInt("${prefix}fixedSpent", 0)
        val fixedBudget = prefs.getInt("${prefix}fixedBudget", 0)
        
        val nextFixedName = prefs.getString("${prefix}nextFixedName", "")
        val nextFixedDate = prefs.getString("${prefix}nextFixedDate", "")
        val nextFixedAmount = prefs.getInt("${prefix}nextFixedAmount", 0)

        val totalSpent = prefs.getInt("${prefix}totalSpent", 0)
        val totalBudget = prefs.getInt("${prefix}totalBudget", 0)
        val remainingDays = prefs.getInt("${prefix}remainingDays", 1)

        val views = RemoteViews(context.packageName, layoutResId)

        // --- Common Fields ---
        views.setTextViewText(R.id.tv_percent, "${dailyPercent}% 已花費")
        views.setTextViewText(R.id.tv_daily, "NT$ ${String.format("%,d", dailyAllowance)}/天")
        
        val remainingPrefix = if (isDailyOver) "超支 " else "結餘 "
        views.setTextViewText(R.id.tv_remaining, "${remainingPrefix}NT$ ${String.format("%,d", Math.abs(dailyRemaining))}")

        views.setTextViewText(R.id.tv_spent_total, "日常 NT$ ${String.format("%,d", dailySpent)} / ${String.format("%,d", dailyBudget)}")
        
        // Dynamically set title based on the month label
        val monthLabel = prefs.getString("${prefix}monthLabel", "")
        val titleText = if (monthLabel.isNullOrEmpty()) {
            if (layoutResId == R.layout.widget_budget_small) "日常預算" else "💡 日常可用餘額"
        } else {
            if (layoutResId == R.layout.widget_budget_small) "日常預算 (${monthLabel})" else "💡 日常可用餘額 (${monthLabel})"
        }
        views.setTextViewText(R.id.tv_title, titleText)

        // Show/Hide prev/next arrows based on synced month range
        if (offset <= minOffset) {
            views.setViewVisibility(R.id.btn_prev, android.view.View.INVISIBLE)
        } else {
            views.setViewVisibility(R.id.btn_prev, android.view.View.VISIBLE)
        }
        if (offset >= maxOffset) {
            views.setViewVisibility(R.id.btn_next, android.view.View.INVISIBLE)
        } else {
            views.setViewVisibility(R.id.btn_next, android.view.View.VISIBLE)
        }

        // Register button actions
        val prevIntent = Intent(context, this.javaClass).apply {
            action = "com.anonymous.financeappnative.ACTION_PREV_MONTH"
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        }
        val prevPI = PendingIntent.getBroadcast(
            context,
            appWidgetId * 10 + 1,
            prevIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.btn_prev, prevPI)

        val nextIntent = Intent(context, this.javaClass).apply {
            action = "com.anonymous.financeappnative.ACTION_NEXT_MONTH"
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        }
        val nextPI = PendingIntent.getBroadcast(
            context,
            appWidgetId * 10 + 2,
            nextIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.btn_next, nextPI)

        // --- 4x1 Specific (Small) ---
        try { views.setTextViewText(R.id.tv_days_left, "剩餘 ${remainingDays} 天") } catch (e: Exception) {}

        // --- 4x2 Specific (Large) ---
        try {
            views.setTextViewText(R.id.tv_fixed_spent, "NT$ ${String.format("%,d", fixedSpent)}")
            views.setTextViewText(R.id.tv_fixed_budget, "固定總額 (預算 ${String.format("%,d", fixedBudget)})")
            
            if (!nextFixedDate.isNullOrEmpty()) {
                views.setTextViewText(R.id.tv_next_due_date, "${nextFixedDate} 待繳")
                views.setTextViewText(R.id.tv_next_due_name, "${nextFixedName} (預計 NT$ ${String.format("%,d", nextFixedAmount)})")
            } else {
                views.setTextViewText(R.id.tv_next_due_date, "無待繳項")
                views.setTextViewText(R.id.tv_next_due_name, "目前沒有待繳的固定支出")
            }
        } catch (e: Exception) {}

        // Colors, Progress Bar & Dynamic Background Gradient (Daily focus)
        if (isDailyOver) {
            views.setTextColor(R.id.tv_remaining, 0xFFEF4444.toInt()) // Red
            views.setTextColor(R.id.tv_daily, 0xFFEF4444.toInt())
            views.setViewVisibility(R.id.progress_bar, android.view.View.GONE)
            views.setViewVisibility(R.id.progress_bar_red, android.view.View.VISIBLE)
            views.setProgressBar(R.id.progress_bar_red, 100, Math.min(dailyPercent, 100), false)
            try {
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_bg_red)
            } catch (e: Exception) {}
        } else {
            views.setTextColor(R.id.tv_remaining, 0xFF4ADE80.toInt()) // Green
            views.setTextColor(R.id.tv_daily, 0xFF2DD4BF.toInt()) // Teal
            views.setViewVisibility(R.id.progress_bar, android.view.View.VISIBLE)
            views.setViewVisibility(R.id.progress_bar_red, android.view.View.GONE)
            views.setProgressBar(R.id.progress_bar, 100, Math.min(dailyPercent, 100), false)
            try {
                views.setInt(R.id.widget_container, "setBackgroundResource", R.drawable.widget_bg)
            } catch (e: Exception) {}
        }

        // --- Partition Deep Link Tap Actions ---
        
        // 1. Click Top Card/Allowances -> Open App Index
        val homeIntent = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("finance-app-native://")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val homePI = PendingIntent.getActivity(context, 101, homeIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(R.id.tv_percent, homePI)
        views.setOnClickPendingIntent(R.id.tv_daily, homePI)
        views.setOnClickPendingIntent(R.id.tv_remaining, homePI)

        // 2. Click Left Budget Card -> Open App Budget tab
        val budgetIntent = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("finance-app-native://budget")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val budgetPI = PendingIntent.getActivity(context, 102, budgetIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        try {
            views.setOnClickPendingIntent(R.id.btn_fixed_budget, budgetPI)
        } catch (e: Exception) {}

        // 3. Click Right Due Cards -> Open App Records/Schedule tab
        val recordsIntent = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("finance-app-native://records")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val recordsPI = PendingIntent.getActivity(context, 103, recordsIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        try {
            views.setOnClickPendingIntent(R.id.btn_next_due, recordsPI)
        } catch (e: Exception) {}
        
        appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    companion object {
        fun updateAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)

            // Sync Small Widgets
            val smallWidgetIds = appWidgetManager.getAppWidgetIds(
                ComponentName(context, BudgetSmallWidgetProvider::class.java)
            )
            val smallProvider = BudgetSmallWidgetProvider()
            for (id in smallWidgetIds) {
                smallProvider.updateWidget(context, appWidgetManager, id)
            }

            // Sync Large Widgets
            val largeWidgetIds = appWidgetManager.getAppWidgetIds(
                ComponentName(context, BudgetLargeWidgetProvider::class.java)
            )
            val largeProvider = BudgetLargeWidgetProvider()
            for (id in largeWidgetIds) {
                largeProvider.updateWidget(context, appWidgetManager, id)
            }
        }
    }
}

class BudgetSmallWidgetProvider : BaseBudgetWidgetProvider(R.layout.widget_budget_small)
class BudgetLargeWidgetProvider : BaseBudgetWidgetProvider(R.layout.widget_budget_large)
