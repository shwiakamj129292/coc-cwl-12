package com.galreport.collector

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.Calendar
import java.util.concurrent.TimeUnit

/**
 * 每天在指定时刻扫描上报一次，然后不再保留任何常驻后台（省电）。
 * 用 WorkManager 的「24 小时周期任务」实现，不用 15 分钟级的高频调度。
 */
object SyncScheduler {
    private const val UNIQUE_NAME = "gal_collector_daily"

    /** 排定「每天 hour:minute 自动扫描一次」；重复调用会替换旧计划。 */
    fun scheduleDaily(context: Context, hour: Int, minute: Int) {
        val delay = initialDelayMillis(hour, minute)
        val request = PeriodicWorkRequestBuilder<SyncWorker>(1, TimeUnit.DAYS)
            .setInitialDelay(delay, TimeUnit.MILLISECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            UNIQUE_NAME,
            ExistingPeriodicWorkPolicy.UPDATE,
            request
        )
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_NAME)
    }

    /** 距离「今天（或明天）的 hour:minute」还有多少毫秒。 */
    private fun initialDelayMillis(hour: Int, minute: Int): Long {
        val now = Calendar.getInstance()
        val next = (now.clone() as Calendar).apply {
            set(Calendar.HOUR_OF_DAY, hour.coerceIn(0, 23))
            set(Calendar.MINUTE, minute.coerceIn(0, 59))
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (!next.after(now)) next.add(Calendar.DAY_OF_YEAR, 1)
        return next.timeInMillis - now.timeInMillis
    }
}
