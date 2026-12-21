package com.galreport.collector

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** 每天一次的后台任务：扫描三类来源 → 上报 → 更新本地快照与状态，跑完即结束（不常驻）。 */
class SyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val prefs = Prefs(applicationContext)
        val outcome = SyncRunner.run(applicationContext, prefs)
        prefs.lastStatus = outcome.summary
        // 省电：只有「可能恢复」的网络 / 服务器错误才重试，且最多 2 次；配置 / 权限问题重试无意义。
        val retriable = outcome.reason == SyncReason.NETWORK ||
            outcome.reason == SyncReason.HTTP ||
            outcome.reason == SyncReason.UNKNOWN
        return if (!outcome.ok && retriable && runAttemptCount < 2) Result.retry() else Result.success()
    }
}
