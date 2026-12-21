package com.galreport.collector

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** 后台定时任务：扫描三类来源 → 上报 → 更新本地快照与状态。 */
class SyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val prefs = Prefs(applicationContext)
        val status = SyncRunner.run(applicationContext, prefs)
        prefs.lastStatus = status
        return if (status.startsWith("上报失败")) Result.retry() else Result.success()
    }
}
