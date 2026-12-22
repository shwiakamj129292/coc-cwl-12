package com.galreport.collector

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.view.Gravity
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var prefs: Prefs

    private lateinit var etBaseUrl: EditText
    private lateinit var etToken: EditText
    private lateinit var etDeviceName: EditText
    private lateinit var etGameDirs: EditText
    private lateinit var etDownloadDirs: EditText
    private lateinit var etKeywords: EditText
    private lateinit var etExclude: EditText
    private lateinit var etDepth: EditText
    private lateinit var etContainers: EditText
    private lateinit var etDailyTime: EditText
    private lateinit var cbEmulator: CheckBox
    private lateinit var cbArchives: CheckBox
    private lateinit var cbApps: CheckBox
    private lateinit var cbScanApkFiles: CheckBox
    private lateinit var cbOnlyGameApps: CheckBox
    private lateinit var cbLookupCover: CheckBox
    private lateinit var btnPickPage: Button
    private lateinit var tvStatus: TextView
    private lateinit var tvVersion: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = Prefs(this)
        bindViews()
        loadPrefs()
        showVersion()

        // 打开 App 时顺手把「每天定时扫描」重新登记一遍（幂等）：万一计划被系统清掉，也能自动恢复。
        if (prefs.baseUrl.isNotBlank() && prefs.token.isNotBlank()) {
            SyncScheduler.scheduleDaily(this, prefs.dailyHour, prefs.dailyMinute)
        }

        findViewById<Button>(R.id.btnSave).setOnClickListener {
            savePrefs()
            SyncScheduler.scheduleDaily(this, prefs.dailyHour, prefs.dailyMinute)
            toast(String.format("已保存：本机每天 %02d:%02d 自动扫描上报一次", prefs.dailyHour, prefs.dailyMinute))
        }
        findViewById<Button>(R.id.btnScanNow).setOnClickListener {
            savePrefs()
            scanNow()
        }
        findViewById<Button>(R.id.btnGrant).setOnClickListener { requestAllFilesAccess() }
        findViewById<Button>(R.id.btnLog).setOnClickListener {
            savePrefs()
            startActivity(Intent(this, LogActivity::class.java))
        }
        findViewById<Button>(R.id.btnPickApps).setOnClickListener {
            savePrefs()
            startActivity(Intent(this, AppPickerActivity::class.java))
        }
        findViewById<Button>(R.id.btnPickFolders).setOnClickListener {
            savePrefs()
            startActivity(
                Intent(this, FolderPickerActivity::class.java)
                    .putExtra(FolderPickerActivity.EXTRA_TARGET, FolderPickerActivity.TARGET_GAME)
            )
        }
        findViewById<Button>(R.id.btnPickDownloadDirs).setOnClickListener {
            savePrefs()
            startActivity(
                Intent(this, FolderPickerActivity::class.java)
                    .putExtra(FolderPickerActivity.EXTRA_TARGET, FolderPickerActivity.TARGET_DOWNLOAD)
            )
        }
        findViewById<Button>(R.id.btnPickPage).setOnClickListener {
            savePrefs()
            pickReportPage()
        }
        findViewById<Button>(R.id.btnGuide).setOnClickListener {
            startActivity(Intent(this, GuideActivity::class.java))
        }
        findViewById<Button>(R.id.btnBackup).setOnClickListener { backupConfig() }
        findViewById<Button>(R.id.btnRestore).setOnClickListener { restoreConfig() }

        ensurePermissions()
        tvStatus.text = prefs.lastStatus.ifBlank { "尚未上报。填写配置后点「立即扫描并上报」。" }

        // 首次打开且还没填令牌：自动弹出「使用教程 / 快速上手」，照着 6 步即可上手。
        if (!prefs.guideSeen && prefs.token.isBlank()) {
            prefs.guideSeen = true
            startActivity(Intent(this, GuideActivity::class.java))
        }
    }

    override fun onResume() {
        super.onResume()
        // 从「选择游戏文件夹」返回后，把最新选中的目录回填到文本框。
        etGameDirs.setText(prefs.gameDirs.joinToString("\n"))
        etDownloadDirs.setText(prefs.downloadDirs.joinToString("\n"))
        val n = prefs.selectedAppPackages.size
        findViewById<Button>(R.id.btnPickApps).text =
            if (n == 0) getString(R.string.btn_pick_apps)
            else getString(R.string.btn_pick_apps) + "（已选 $n）"
        val f = prefs.gameDirs.size
        findViewById<Button>(R.id.btnPickFolders).text =
            if (f == 0) getString(R.string.btn_pick_folders)
            else getString(R.string.btn_pick_folders) + "（已选 $f）"
        val d = prefs.downloadDirs.size
        findViewById<Button>(R.id.btnPickDownloadDirs).text =
            if (d == 0) getString(R.string.btn_pick_download_dirs)
            else getString(R.string.btn_pick_download_dirs) + "（已选 $d）"
        refreshPickPageButton()
    }

    private fun bindViews() {
        etBaseUrl = findViewById(R.id.etBaseUrl)
        etToken = findViewById(R.id.etToken)
        etDeviceName = findViewById(R.id.etDeviceName)
        etGameDirs = findViewById(R.id.etGameDirs)
        etDownloadDirs = findViewById(R.id.etDownloadDirs)
        etKeywords = findViewById(R.id.etKeywords)
        etExclude = findViewById(R.id.etExclude)
        etDepth = findViewById(R.id.etDepth)
        etContainers = findViewById(R.id.etContainers)
        etDailyTime = findViewById(R.id.etDailyTime)
        cbEmulator = findViewById(R.id.cbEmulator)
        cbArchives = findViewById(R.id.cbArchives)
        cbApps = findViewById(R.id.cbApps)
        cbScanApkFiles = findViewById(R.id.cbScanApkFiles)
        cbOnlyGameApps = findViewById(R.id.cbOnlyGameApps)
        cbLookupCover = findViewById(R.id.cbLookupCover)
        btnPickPage = findViewById(R.id.btnPickPage)
        tvStatus = findViewById(R.id.tvStatus)
        tvVersion = findViewById(R.id.tvVersion)
    }

    private fun loadPrefs() {
        etBaseUrl.setText(prefs.baseUrl)
        etToken.setText(prefs.token)
        etDeviceName.setText(prefs.deviceName)
        etGameDirs.setText(prefs.gameDirs.joinToString("\n"))
        etDownloadDirs.setText(prefs.downloadDirs.joinToString("\n"))
        etKeywords.setText(prefs.keywords.joinToString(","))
        etExclude.setText(prefs.excludeKeywords.joinToString(","))
        etDepth.setText(prefs.scanDepth.toString())
        etContainers.setText(prefs.containerNames.joinToString(","))
        etDailyTime.setText(String.format("%02d:%02d", prefs.dailyHour, prefs.dailyMinute))
        cbEmulator.isChecked = prefs.scanEmulator
        cbArchives.isChecked = prefs.scanArchives
        cbApps.isChecked = prefs.scanApps
        cbScanApkFiles.isChecked = prefs.scanApkFiles
        cbOnlyGameApps.isChecked = prefs.onlyGameApps
        cbLookupCover.isChecked = prefs.lookupCover
    }

    private fun savePrefs() {
        prefs.baseUrl = etBaseUrl.text.toString()
        prefs.token = etToken.text.toString()
        prefs.deviceName = etDeviceName.text.toString()
        prefs.gameDirs = etGameDirs.text.toString().split("\n").map { it.trim() }.filter { it.isNotEmpty() }
        prefs.downloadDirs = etDownloadDirs.text.toString().split("\n").map { it.trim() }.filter { it.isNotEmpty() }
        prefs.keywords = etKeywords.text.toString().split(",", "，").map { it.trim() }.filter { it.isNotEmpty() }
        prefs.excludeKeywords = etExclude.text.toString().split(",", "，").map { it.trim() }.filter { it.isNotEmpty() }
        prefs.scanDepth = (etDepth.text.toString().trim().toIntOrNull() ?: 4).coerceIn(1, 12)
        prefs.containerNames = etContainers.text.toString().split(",", "，").map { it.trim() }.filter { it.isNotEmpty() }
        prefs.scanEmulator = cbEmulator.isChecked
        prefs.scanArchives = cbArchives.isChecked
        prefs.scanApps = cbApps.isChecked
        prefs.scanApkFiles = cbScanApkFiles.isChecked
        prefs.onlyGameApps = cbOnlyGameApps.isChecked
        prefs.lookupCover = cbLookupCover.isChecked
        val (hour, minute) = parseDailyTime(etDailyTime.text.toString())
        prefs.dailyHour = hour
        prefs.dailyMinute = minute
        etDailyTime.setText(String.format("%02d:%02d", hour, minute))
    }

    /** 解析「HH:mm」；非法或空则回落到默认 03:00。 */
    private fun parseDailyTime(raw: String): Pair<Int, Int> {
        val parts = raw.trim().replace("：", ":").split(":")
        val h = parts.getOrNull(0)?.trim()?.toIntOrNull()
        val m = parts.getOrNull(1)?.trim()?.toIntOrNull()
        if (h == null || m == null || h !in 0..23 || m !in 0..59) return 3 to 0
        return h to m
    }

    /** 刷新「选择游戏库归属页面」按钮文案，显示当前归属。 */
    private fun refreshPickPageButton() {
        if (!::btnPickPage.isInitialized) return
        btnPickPage.isEnabled = true
        val title = prefs.reportPageTitle
        val pageId = prefs.reportPageId
        btnPickPage.text = if (title.isNotEmpty()) {
            "选择游戏库归属页面（当前：$title）"
        } else if (pageId == "main") {
            getString(R.string.btn_pick_page) + "（当前：主页面）"
        } else {
            getString(R.string.btn_pick_page)
        }
    }

    /** 从网站读取可选页面并在弹窗里让用户选一个，选中即把本设备游戏库归属到该页面。 */
    private fun pickReportPage() {
        val baseUrl = prefs.baseUrl.trim()
        val token = prefs.token.trim()
        if (baseUrl.isEmpty() || token.isEmpty()) {
            toast("请先填写服务器地址与上报令牌")
            return
        }
        btnPickPage.isEnabled = false
        btnPickPage.text = "读取页面中…"
        Thread {
            try {
                val result = ReportPagesClient(baseUrl, token).fetch()
                runOnUiThread {
                    prefs.reportPageTitle = result.pages.firstOrNull { it.id == result.pageId }?.title ?: ""
                    prefs.reportPageId = result.pageId
                    showPageChooser(result)
                }
            } catch (e: Exception) {
                runOnUiThread {
                    toast("读取失败：${e.message}")
                    refreshPickPageButton()
                }
            }
        }.start()
    }

    private fun showPageChooser(result: ReportPages) {
        if (result.pages.isEmpty()) {
            toast("网站上还没有页面，请先在网站创建一个页面")
            refreshPickPageButton()
            return
        }
        val labels = result.pages.map { p ->
            val prefix = if (p.id == result.pageId) "✓ " else ""
            val lock = if (p.access == "admin") "（仅管理员可见）" else ""
            "$prefix${p.title}$lock"
        }.toTypedArray()
        val checked = result.pages.indexOfFirst { it.id == result.pageId }.coerceAtLeast(0)
        AlertDialog.Builder(this)
            .setTitle("游戏库归属页面")
            .setSingleChoiceItems(labels, checked) { dialog, which ->
                dialog.dismiss()
                bindReportPage(result.pages[which])
            }
            .setNegativeButton("取消") { _, _ -> refreshPickPageButton() }
            .setOnCancelListener { refreshPickPageButton() }
            .show()
    }

    private fun bindReportPage(page: ReportPage) {
        val baseUrl = prefs.baseUrl.trim()
        val token = prefs.token.trim()
        Thread {
            try {
                val pageId = ReportPagesClient(baseUrl, token).bind(page.id)
                prefs.reportPageId = pageId
                prefs.reportPageTitle = page.title
                runOnUiThread {
                    toast("已把本机游戏库归属到：${page.title}")
                    refreshPickPageButton()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    toast("绑定失败：${e.message}")
                    refreshPickPageButton()
                }
            }
        }.start()
    }

    private fun scanNow() {
        val button = findViewById<Button>(R.id.btnScanNow)
        button.isEnabled = false
        tvStatus.text = "完整扫描中…（手动 = 完整扫描；跑完会自动关闭 App 以省电，失败会自动补传）"
        Thread {
            // 手动扫描 = 强制完整扫描（不只看名字 / 大小），把所有游戏状态重新核对一遍。
            val outcome = SyncRunner.run(this, prefs, forceFull = true)
            prefs.lastStatus = outcome.summary // 结果已持久化，下次打开仍可看到
            // 网络类失败：排一个补跑任务，保证最终全部上传完成。
            if (outcome.reason == SyncReason.NETWORK ||
                outcome.reason == SyncReason.HTTP ||
                outcome.reason == SyncReason.UNKNOWN
            ) {
                SyncScheduler.enqueueContinue(this)
            }
            runOnUiThread {
                tvStatus.text = outcome.summary
                button.isEnabled = true
                toast(outcome.summary.substringBefore('\n'))
                // 采集 + 上传完成、网站接收录入后，主动关闭本机进程，不常驻后台。
                closeToSavePower()
            }
        }.start()
    }

    /**
     * 关掉界面与进程：手动跑完一轮就退出，不留任何后台耗电。
     * 走 [closeProcessSoon]（主线程 Looper）而非绑在 TextView 上的延时回调，
     * 这样即便界面已被回收 / 重建，也一定能结束进程。
     */
    private fun closeToSavePower() {
        closeProcessSoon(2500L) { if (!isFinishing && !isDestroyed) finishAndRemoveTask() }
    }

    private fun ensurePermissions() {
        if (Build.VERSION.SDK_INT <= 32 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE),
                1001
            )
        }
        if (Build.VERSION.SDK_INT >= 30 && !Environment.isExternalStorageManager()) {
            tvStatus.text = "提示：尚未授予「所有文件访问」权限，扫描目录会失败。请点下方按钮申请。"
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
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE),
                1001
            )
        }
    }

    /** 显示当前安装的版本号，便于对照网站上的「最新版本」判断是否需要更新。 */
    private fun showVersion() {
        val name = try {
            packageManager.getPackageInfo(packageName, 0).versionName
        } catch (_: Exception) {
            null
        }
        tvVersion.text = "当前版本 v${name ?: "未知"}　—　对照网站上的「最新版本」即可判断是否有更新"
    }

    /**
     * 备份：把全部设置导出成一段「备份码」，复制到剪贴板并弹窗展示。
     * 换新包 / 换手机后，用「从备份恢复配置」粘贴这段码即可恢复——尤其是 `#R-` 令牌，
     * 填回同一个令牌，网站上已有的游戏库与人工标注会全部继承回来。
     */
    private fun backupConfig() {
        savePrefs() // 先把当前输入落盘，保证备份的是最新设置
        val code = prefs.exportBackupJson()
        try {
            val cm = getSystemService(ClipboardManager::class.java)
            cm?.setPrimaryClip(ClipData.newPlainText("gal-collector-config", code))
        } catch (_: Exception) {
        }
        val tv = TextView(this).apply {
            text = code
            setTextIsSelectable(true)
            textSize = 12f
            setPadding(32, 24, 32, 24)
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.backup_title)
            .setMessage(R.string.backup_msg)
            .setView(tv)
            .setPositiveButton(R.string.dialog_ok, null)
            .show()
    }

    /** 恢复：粘贴备份码，解析写回全部设置并刷新界面。 */
    private fun restoreConfig() {
        val pasted = try {
            getSystemService(ClipboardManager::class.java)
                ?.primaryClip?.getItemAt(0)?.text?.toString().orEmpty()
        } catch (_: Exception) {
            ""
        }
        val input = EditText(this).apply {
            hint = getString(R.string.restore_hint)
            setText(pasted)
            gravity = Gravity.TOP or Gravity.START
            minLines = 3
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.restore_title)
            .setView(input)
            .setPositiveButton(R.string.restore_ok) { _, _ ->
                if (prefs.importBackupJson(input.text.toString())) {
                    loadPrefs()
                    onResume()
                    toast("已恢复全部配置，点「保存设置」后长期生效")
                } else {
                    toast("备份码无法识别，请确认粘贴完整")
                }
            }
            .setNegativeButton(R.string.dialog_cancel, null)
            .show()
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
