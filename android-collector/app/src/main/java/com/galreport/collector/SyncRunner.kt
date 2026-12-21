package com.galreport.collector

import android.content.Context

/** 采集 + 差分 + 上报的可复用例程：定时任务与「立即扫描」共用。 */
object SyncRunner {
    fun run(context: Context, prefs: Prefs): String {
        if (prefs.baseUrl.isBlank() || prefs.token.isBlank()) {
            return "未配置：请先填写服务器地址与 #R- 上报令牌"
        }
        return try {
            val games = GameCollector.collect(context, prefs)
            val prev = SnapshotStore.load(context)
            val keys = games.map { it.key }.toSet()
            val localAdded = keys - prev
            val localRemoved = prev - keys

            val result = Reporter(prefs.baseUrl, prefs.token)
                .sync(prefs.effectiveDeviceName(), games)

            val now = System.currentTimeMillis()
            SnapshotStore.save(context, keys, now)
            prefs.lastSyncAt = now
            buildString {
                appendLine("上报成功：本机共 ${games.size} 个")
                appendLine("服务端 新增 ${result.added} / 卸载 ${result.removed} / 更新 ${result.updated}")
                appendLine("本机 新增 ${localAdded.size} / 消失 ${localRemoved.size}")
                append("时间 ${fmtTime(now)}")
            }
        } catch (e: Exception) {
            "上报失败：" + (e.message ?: e.toString())
        }
    }
}
