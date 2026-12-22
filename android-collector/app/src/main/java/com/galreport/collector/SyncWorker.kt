package com.galreport.collector

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.Process
import androidx.work.Worker
import androidx.work.WorkerParameters

/**
 * 任务跑完后延时结束本进程（省电）：定时任务与手动扫描都靠它，不常驻后台。
 * 用主线程 Looper 排队执行，**不依赖任何界面（Activity / View）是否还在**，确保一定会跑到；
 * 延时是为了留出时间让 WorkManager 把结果落盘、以及让用户看清结果提示。
 */
fun closeProcessSoon(delayMs: Long, beforeKill: (() -> Unit)? = null) {
    Handler(Looper.getMainLooper()).postDelayed({
        try {
            beforeKill?.invoke()
        } catch (_: Exception) {
            // 界面已不在也无所谓，下面照样结束进程。
        }
        Process.killProcess(Process.myPid())
    }, delayMs)
}

/** 每天一次的后台任务：扫描 → 上报 → 更新本地快照与状态，跑完即结束（不常驻）。 */
class SyncWorker(appContext: Context, params: WorkerParameters) : Worker(appContext, params) {
    override fun doWork(): Result {
        val prefs = Prefs(applicationContext)
        val outcome = SyncRunner.run(applicationContext, prefs)
        prefs.lastStatus = outcome.summary
        return when (outcome.reason) {
            SyncReason.OK -> finishAndClose()
            // 网络 / 服务器 / 未知错误：先由 WorkManager 快速重试几次；仍不行就排个补跑任务稍后再传，
            // 保证「全部上传完成」之前不会真的停下（pendingUpload 仍为 true）。
            SyncReason.NETWORK, SyncReason.HTTP, SyncReason.UNKNOWN ->
                if (runAttemptCount < 3) Result.retry()
                else {
                    SyncScheduler.enqueueContinue(applicationContext)
                    finishAndClose()
                }
            // 未配置 / 缺权限：重试没有意义，等用户处理。
            else -> finishAndClose()
        }
    }

    /**
     * 一轮真正跑完（不再重试）后返回成功，并延时结束进程省电——到点由系统再启动即可。
     * 延时 5 秒是为了让 WorkManager 先把结果落盘，避免被误判成「没跑完」而重跑。
     */
    private fun finishAndClose(): Result {
        closeProcessSoon(5000L)
        return Result.success()
    }
}
