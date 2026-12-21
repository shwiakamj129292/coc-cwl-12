package com.galreport.collector

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** 每天一次的后台任务：扫描 → 上报 → 更新本地快照与状态，跑完即结束（不常驻）。 */
class SyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val prefs = Prefs(applicationContext)
        val outcome = SyncRunner.run(applicationContext, prefs)
        prefs.lastStatus = outcome.summary
        return when (outcome.reason) {
            SyncReason.OK -> Result.success()
            // 网络 / 服务器 / 未知错误：先由 WorkManager 快速重试几次；仍不行就排个补跑任务稍后再传，
            // 保证「全部上传完成」之前不会真的停下（pendingUpload 仍为 true）。
            SyncReason.NETWORK, SyncReason.HTTP, SyncReason.UNKNOWN ->
                if (runAttemptCount < 3) Result.retry()
                else {
                    SyncScheduler.enqueueContinue(applicationContext)
                    Result.success()
                }
            // 未配置 / 缺权限：重试没有意义，等用户处理。
            else -> Result.success()
        }
    }
}
