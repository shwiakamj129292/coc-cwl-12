package com.galreport.collector

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * 开机 / 重启后系统会发这个广播：自动把「每天定时扫描」重新登记上（否则重启后计划可能被清掉），
 * 并且如果上次有「还没全部上传成功」的数据，立刻补排一次，保证最终完整上传，全程无需打开 App。
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != "android.intent.action.QUICKBOOT_POWERON"
        ) {
            return
        }
        val prefs = Prefs(context)
        if (prefs.baseUrl.isBlank() || prefs.token.isBlank()) return
        SyncScheduler.scheduleDaily(context, prefs.dailyHour, prefs.dailyMinute)
        if (prefs.pendingUpload) SyncScheduler.enqueueContinue(context, 0L)
    }
}
