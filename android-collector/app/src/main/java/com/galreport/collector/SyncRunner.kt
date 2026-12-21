package com.galreport.collector

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import androidx.core.content.ContextCompat
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

/** 运行结果的原因分类，用于日志与诊断建议。 */
enum class SyncReason {
    OK,             // 成功
    NOT_CONFIGURED, // 没填地址 / 令牌
    NO_PERMISSION,  // 缺「所有文件访问」权限
    NETWORK,        // 网络不通 / 超时 / DNS
    HTTP,           // 服务器返回错误（地址或令牌不对、站点未部署等）
    UNKNOWN         // 其它异常
}

data class SyncOutcome(val ok: Boolean, val reason: SyncReason, val summary: String)

/** 采集 + 差分 + 上报的可复用例程：定时任务与「立即扫描」共用；每次结果写入 RunLog。 */
object SyncRunner {
    /** 距离上次「完整扫描」超过这个间隔，就自动做一次完整扫描；其余日常走快速对照。 */
    private const val FULL_SCAN_INTERVAL_MS = 7L * 24 * 3600 * 1000

    /**
     * @param forceFull 手动触发时传 true，强制完整扫描；自动任务传 false（日常快速对照，约每周自动完整一次）。
     *   注意：无论哪种模式，**新出现的游戏都会完整扫描**，只有「缓存里已存在且名字 / 大小没变」的才走快速对照跳过。
     */
    fun run(context: Context, prefs: Prefs, forceFull: Boolean = false): SyncOutcome {
        if (prefs.baseUrl.isBlank() || prefs.token.isBlank()) {
            return finish(context, SyncReason.NOT_CONFIGURED,
                "未配置：请先填写服务器地址与 #R- 上报令牌")
        }
        if (needsStorage(prefs) && !hasStorageAccess(context)) {
            return finish(context, SyncReason.NO_PERMISSION,
                "缺少「所有文件访问」权限：扫不到解压目录 / 压缩包，请点「申请所有文件访问权限」后重试")
        }
        val startedAt = System.currentTimeMillis()
        val full = forceFull || prefs.lastFullScanAt == 0L ||
            startedAt - prefs.lastFullScanAt >= FULL_SCAN_INTERVAL_MS
        return try {
            val games = GameCollector.collect(context, prefs, full)
            val prev = SnapshotStore.load(context)
            val keys = games.map { it.key }.toSet()
            val localAdded = keys - prev
            val localRemoved = prev - keys

            // 标记「有待上传数据」：只有全部上传成功后才清除，中途失败会自动补传，保证传完才停。
            prefs.pendingUpload = true
            val result = Reporter(prefs.baseUrl, prefs.token)
                .sync(prefs.effectiveDeviceName(), games)

            val now = System.currentTimeMillis()
            SnapshotStore.save(context, keys, now)
            prefs.lastSyncAt = now
            if (full) prefs.lastFullScanAt = now
            prefs.pendingUpload = false
            val mode = if (full) "完整扫描" else "快速对照（名字 / 大小未变的已跳过）"
            val msg = buildString {
                appendLine("上报成功（$mode）：本机共 ${games.size} 个")
                appendLine("服务端 新增 ${result.added} / 卸载 ${result.removed} / 更新 ${result.updated}")
                appendLine("本机 新增 ${localAdded.size} / 消失 ${localRemoved.size}")
                append("时间 ${fmtTime(now)}")
            }
            finish(context, SyncReason.OK, msg)
        } catch (e: Exception) {
            val (reason, hint) = classify(e)
            finish(context, reason, "上报失败：${e.message ?: e.toString()}\n建议：$hint")
        }
    }

    private fun finish(context: Context, reason: SyncReason, summary: String): SyncOutcome {
        val ok = reason == SyncReason.OK
        RunLog.add(context, RunRecord(System.currentTimeMillis(), ok, reason.name, summary))
        return SyncOutcome(ok, reason, summary)
    }

    private fun needsStorage(prefs: Prefs) = prefs.scanEmulator || prefs.scanArchives || prefs.scanApkFiles

    private fun hasStorageAccess(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= 30) {
            Environment.isExternalStorageManager()
        } else {
            ContextCompat.checkSelfPermission(context, Manifest.permission.READ_EXTERNAL_STORAGE) ==
                PackageManager.PERMISSION_GRANTED
        }

    /** 把异常翻译成「原因分类 + 一句可执行的解决建议」。 */
    private fun classify(e: Exception): Pair<SyncReason, String> {
        val m = (e.message ?: "").lowercase()
        return when {
            e is SecurityException ->
                SyncReason.NO_PERMISSION to "存储 / 网络权限被拒，请到系统设置里重新授权。"
            e is UnknownHostException ->
                SyncReason.NETWORK to "域名解析失败：换用能打开的站点地址（workers.dev 在国内常被污染），或切换网络。"
            e is SocketTimeoutException ->
                SyncReason.NETWORK to "连得上但超时：网络不稳或站点受限，稍后重试或换个网络。"
            e is ConnectException ->
                SyncReason.NETWORK to "无法连接服务器：核对服务器地址，确认手机能打开该站点。"
            m.startsWith("http") ->
                SyncReason.HTTP to "站点返回错误：确认地址、#R- 令牌是否正确，且站点已部署可访问。"
            e is IOException ->
                SyncReason.NETWORK to "网络异常：检查网络后重试。"
            else ->
                SyncReason.UNKNOWN to "未知异常：稍后重试；若持续失败，再检查地址与令牌。"
        }
    }
}
