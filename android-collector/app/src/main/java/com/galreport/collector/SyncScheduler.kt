package com.galreport.collector

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.Calendar
import java.util.concurrent.TimeUnit

/**
 * 每天在指定时刻扫描上报一次，然后不再保留任何常驻后台（省电）。
 * 用 WorkManager 的「24 小时周期任务」实现，不用 15 分钟级的高频调度。
 * 日常是「快速对照」；约每 7 天自动做一次「完整扫描」（也可随时手动触发）。
 */
object SyncScheduler {
    private const val UNIQUE_NAME = "gal_collector_daily"
    private const val CONTINUE_NAME = "gal_collector_continue"

    /** 排定「每天 hour:minute 自动扫描一次」；重复调用会替换旧计划。 */
    fun scheduleDaily(context: Context, hour: Int, minute: Int) {
        val delay = initialDelayMillis(hour, minute)
        val request = PeriodicWorkRequestBuilder<SyncWorker>(1, TimeUnit.DAYS)
            .setInitialDelay(delay, TimeUnit.MILLISECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            UNIQUE_NAME,
            ExistingPeriodicWorkPolicy.UPDATE,
            request
        )
    }

    /**
     * 上一次没跑完（网络失败 / 还没全部上传成功）时，尽快再排一次，直到「全部上传完成」才真正停下。
     * 用 KEEP 保证同一时刻只挂着一个补跑任务，不会越排越多。
     */
    fun enqueueContinue(context: Context, delayMs: Long = 15L * 60_000L) {
        val request = OneTimeWorkRequestBuilder<SyncWorker>()
            .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(CONTINUE_NAME, ExistingWorkPolicy.KEEP, request)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_NAME)
        WorkManager.getInstance(context).cancelUniqueWork(CONTINUE_NAME)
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
