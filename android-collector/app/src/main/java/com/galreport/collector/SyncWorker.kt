package com.galreport.collector

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** 每天一次的后台任务：扫描三类来源 → 上报 → 更新本地快照与状态，跑完即结束（不常驻）。 */
class SyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val prefs = Prefs(applicationContext)
        val status = SyncRunner.run(applicationContext, prefs)
        prefs.lastStatus = status
        // 省电：失败最多重试 2 次，仍失败就交给下一次「每天一次」的任务，不做无休止唤醒。
        return if (status.startsWith("上报失败") && runAttemptCount < 2) Result.retry() else Result.success()
    }
}
