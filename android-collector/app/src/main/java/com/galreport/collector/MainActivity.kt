package com.galreport.collector

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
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
    private lateinit var etDailyTime: EditText
    private lateinit var cbEmulator: CheckBox
    private lateinit var cbArchives: CheckBox
    private lateinit var cbApps: CheckBox
    private lateinit var cbOnlyGameApps: CheckBox
    private lateinit var cbLookupCover: CheckBox
    private lateinit var tvStatus: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = Prefs(this)
        bindViews()
        loadPrefs()

        findViewById<Button>(R.id.btnSave).setOnClickListener {
            savePrefs()
            SyncScheduler.schedule(this, prefs.intervalMinutes)
            toast("已保存，并启动每 ${prefs.intervalMinutes} 分钟的定时上报")
        }
        findViewById<Button>(R.id.btnScanNow).setOnClickListener {
            savePrefs()
            scanNow()
        }
        findViewById<Button>(R.id.btnGrant).setOnClickListener { requestAllFilesAccess() }

        ensurePermissions()
        tvStatus.text = prefs.lastStatus.ifBlank { "尚未上报。填写配置后点「立即扫描并上报」。" }
    }

    private fun bindViews() {
        etBaseUrl = findViewById(R.id.etBaseUrl)
        etToken = findViewById(R.id.etToken)
        etDeviceName = findViewById(R.id.etDeviceName)
        etGameDirs = findViewById(R.id.etGameDirs)
        etDownloadDirs = findViewById(R.id.etDownloadDirs)
        etKeywords = findViewById(R.id.etKeywords)
        etInterval = findViewById(R.id.etInterval)
        cbEmulator = findViewById(R.id.cbEmulator)
        cbArchives = findViewById(R.id.cbArchives)
        cbApps = findViewById(R.id.cbApps)
        cbOnlyGameApps = findViewById(R.id.cbOnlyGameApps)
        cbLookupCover = findViewById(R.id.cbLookupCover)
        tvStatus = findViewById(R.id.tvStatus)
    }

    private fun loadPrefs() {
        etBaseUrl.setText(prefs.baseUrl)
        etToken.setText(prefs.token)
        etDeviceName.setText(prefs.deviceName)
        etGameDirs.setText(prefs.gameDirs.joinToString("\n"))
        etDownloadDirs.setText(prefs.downloadDirs.joinToString("\n"))
        etKeywords.setText(prefs.keywords.joinToString(","))
        etInterval.setText(prefs.intervalMinutes.toString())
        cbEmulator.isChecked = prefs.scanEmulator
        cbArchives.isChecked = prefs.scanArchives
        cbApps.isChecked = prefs.scanApps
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
        prefs.scanEmulator = cbEmulator.isChecked
        prefs.scanArchives = cbArchives.isChecked
        prefs.scanApps = cbApps.isChecked
        prefs.onlyGameApps = cbOnlyGameApps.isChecked
        prefs.lookupCover = cbLookupCover.isChecked
        prefs.intervalMinutes = (etInterval.text.toString().toIntOrNull() ?: 60).coerceAtLeast(15)
        etInterval.setText(prefs.intervalMinutes.toString())
    }

    private fun scanNow() {
        val button = findViewById<Button>(R.id.btnScanNow)
        button.isEnabled = false
        tvStatus.text = "扫描中…"
        Thread {
            val status = SyncRunner.run(this, prefs)
            prefs.lastStatus = status
            runOnUiThread {
                tvStatus.text = status
                button.isEnabled = true
            }
        }.start()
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

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
