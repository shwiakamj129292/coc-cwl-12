package com.galreport.collector

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.PowerManager
import android.provider.Settings
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * 任务记录 / 诊断：看每天跑没跑、哪天失败、被什么干扰，以及对应的解决办法。
 */
class LogActivity : AppCompatActivity() {
    private lateinit var prefs: Prefs
    private lateinit var tvNextRun: TextView
    private lateinit var tvDiag: TextView
    private lateinit var tvHistory: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_log)
        prefs = Prefs(this)

        tvNextRun = findViewById(R.id.tvNextRun)
        tvDiag = findViewById(R.id.tvDiag)
        tvHistory = findViewById(R.id.tvHistory)

        findViewById<Button>(R.id.btnIgnoreBattery).setOnClickListener { requestIgnoreBattery() }
        findViewById<Button>(R.id.btnGrantFiles).setOnClickListener { requestAllFilesAccess() }
        findViewById<Button>(R.id.btnClearLog).setOnClickListener {
            RunLog.clear(this)
            render()
            toast("已清空运行记录")
        }
        findViewById<Button>(R.id.btnBack).setOnClickListener { finish() }
    }

    override fun onResume() {
        super.onResume()
        render() // 从系统设置页返回后刷新权限 / 白名单状态
    }

    private fun render() {
        val time = String.format("%02d:%02d", prefs.dailyHour, prefs.dailyMinute)
        val log = RunLog.load(this)
        val last = log.firstOrNull()

        tvNextRun.text = buildString {
            append("计划：本机每天 $time 自动扫描上报一次。\n")
            if (last == null) append("上次实际运行：暂无记录")
            else append("上次实际运行：${fmtTime(last.at)}（${if (last.ok) "成功" else "失败"}）")
        }

        tvDiag.text = buildDiagnosis(time, log)

        tvHistory.text = buildString {
            if (log.isEmpty()) {
                append("（还没有运行记录）")
            } else {
                for (r in log.take(20)) {
                    val mark = if (r.ok) "✅" else "❌"
                    val firstLine = r.summary.lineSequence().firstOrNull().orEmpty()
                    appendLine("$mark ${fmtTime(r.at)}  [${reasonLabel(r.reason)}]")
                    appendLine("    $firstLine")
                }
            }
        }
    }

    private fun buildDiagnosis(time: String, log: List<RunRecord>): String {
        val problems = ArrayList<String>()

        if (prefs.baseUrl.isBlank() || prefs.token.isBlank()) {
            problems.add("未配置服务器地址 / 令牌：回上一页填好后点「保存设置」。")
        }
        if ((prefs.scanEmulator || prefs.scanArchives) && !hasStorageAccess()) {
            problems.add("缺少「所有文件访问」权限：扫不到解压目录 / 压缩包，点下面按钮授予。")
        }
        if (!isIgnoringBattery()) {
            problems.add("未加入电池优化白名单：系统可能延后或直接跳过每日任务，点下面按钮加入。")
        }

        val sb = StringBuilder()
        if (problems.isEmpty()) {
            sb.appendLine("✓ 配置、权限、省电白名单均正常。")
        } else {
            for (p in problems) sb.appendLine("• $p")
        }

        val last = log.firstOrNull()
        if (last == null) {
            sb.appendLine("• 还没有运行记录：若已保存设置，等到达设定时间（$time）即可；一直不跑请看上面的电池优化 / 自启动设置。")
        } else {
            if (last.ok && System.currentTimeMillis() - last.at > 26L * 3600_000L) {
                val hours = (System.currentTimeMillis() - last.at) / 3600_000L
                sb.appendLine("• 已 $hours 小时没有成功运行：每日任务可能被系统清理，请加入白名单并允许「自启动 / 后台运行」。")
            }
            val fails = log.take(7).count { !it.ok }
            if (fails > 0) {
                sb.appendLine("• 最近 ${minOf(7, log.size)} 次里有 $fails 次失败，原因见下方记录。")
            }
            if (!last.ok) {
                val advice = last.summary.substringAfter("建议：", "").ifBlank { "见下方记录" }
                sb.appendLine("• 上次失败（${reasonLabel(last.reason)}）：$advice")
            }
        }
        sb.append("• 国产 ROM 还需在系统设置里允许本应用「自启动 / 后台运行」，否则每日任务可能不触发。")
        return sb.toString()
    }

    private fun requestIgnoreBattery() {
        if (isIgnoringBattery()) {
            toast("已在电池优化白名单里，无需重复设置")
            return
        }
        try {
            startActivity(
                Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:$packageName")
                )
            )
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: Exception) {
                toast("请到「设置 → 电池 → 电池优化」里把本应用设为不优化")
            }
        }
    }

    private fun requestAllFilesAccess() {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:$packageName")
                    )
                )
            } catch (_: Exception) {
                try {
                    startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                } catch (_: Exception) {
                    toast("请到系统设置里手动开启「所有文件访问」")
                }
            }
        } else {
            toast("当前系统无需该权限（Android 11 以下）")
        }
    }

    private fun hasStorageAccess(): Boolean =
        if (Build.VERSION.SDK_INT >= 30) {
            Environment.isExternalStorageManager()
        } else {
            ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) ==
                PackageManager.PERMISSION_GRANTED
        }

    private fun isIgnoringBattery(): Boolean {
        val pm = getSystemService(POWER_SERVICE) as? PowerManager ?: return false
        return pm.isIgnoringBatteryOptimizations(packageName)
    }

    private fun reasonLabel(reason: String): String = when (reason) {
        "OK" -> "成功"
        "NOT_CONFIGURED" -> "未配置"
        "NO_PERMISSION" -> "权限不足"
        "NETWORK" -> "网络问题"
        "HTTP" -> "服务器错误"
        else -> "未知错误"
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
