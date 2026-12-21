package com.galreport.translate

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

/**
 * 主界面：引导用户授权「悬浮窗」与「屏幕共享」，然后启动翻译前台服务。
 */
class MainActivity : AppCompatActivity() {

    private lateinit var btnStart: Button
    private lateinit var btnStop: Button
    private lateinit var txtStatus: TextView
    private lateinit var chkOnline: CheckBox
    private lateinit var edtBaseUrl: EditText
    private lateinit var edtApiKey: EditText
    private lateinit var edtModel: EditText
    private lateinit var btnSaveOnline: Button
    private var pendingStart = false

    private val projectionManager: MediaProjectionManager
        get() = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        btnStart = findViewById(R.id.btn_start)
        btnStop = findViewById(R.id.btn_stop)
        txtStatus = findViewById(R.id.txt_status)
        chkOnline = findViewById(R.id.chk_online)
        edtBaseUrl = findViewById(R.id.edt_base_url)
        edtApiKey = findViewById(R.id.edt_api_key)
        edtModel = findViewById(R.id.edt_model)
        btnSaveOnline = findViewById(R.id.btn_save_online)

        btnStart.setOnClickListener { startFlow() }
        btnStop.setOnClickListener { stopTranslate() }
        btnSaveOnline.setOnClickListener { saveOnlineSettings() }
        loadOnlineSettings()
    }

    /** 把已保存的在线翻译设置读进输入框；没填过就显示默认值，省得用户去查。 */
    private fun loadOnlineSettings() {
        val cfg = OnlineTranslator.load(this)
        chkOnline.isChecked = OnlineTranslator.isEnabled(this)
        edtBaseUrl.setText(cfg.baseUrl.ifBlank { OnlineTranslator.DEFAULT_BASE_URL })
        edtApiKey.setText(cfg.apiKey)
        edtModel.setText(cfg.model.ifBlank { OnlineTranslator.DEFAULT_MODEL })
    }

    private fun saveOnlineSettings() {
        OnlineTranslator.save(
            this,
            enabled = chkOnline.isChecked,
            baseUrl = edtBaseUrl.text.toString(),
            apiKey = edtApiKey.text.toString(),
            model = edtModel.text.toString(),
        )
        val msg = if (chkOnline.isChecked) {
            "已保存在线翻译设置"
        } else {
            "已关闭在线翻译（改用端侧离线模型）"
        }
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    }

    override fun onResume() {
        super.onResume()
        refreshUi()
    }

    private fun refreshUi() {
        val running = TranslateService.running
        btnStart.isEnabled = !running
        btnStop.isEnabled = running
        txtStatus.text = when {
            running && TranslateService.paused -> "已暂停（点悬浮按钮继续）"
            running -> "翻译中…"
            else -> "未开始"
        }
    }

    private fun startFlow() {
        requestNotificationPermission()
        if (!Settings.canDrawOverlays(this)) {
            pendingStart = true
            Toast.makeText(this, "请先允许「显示在其他应用上层」，这样才能显示悬浮按钮和字幕条", Toast.LENGTH_LONG).show()
            startActivityForResult(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")),
                REQ_OVERLAY
            )
            return
        }
        pendingStart = false
        requestProjection()
    }

    private fun requestProjection() {
        startActivityForResult(projectionManager.createScreenCaptureIntent(), REQ_PROJECTION)
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFICATION)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        when (requestCode) {
            REQ_OVERLAY -> {
                if (Settings.canDrawOverlays(this) && pendingStart) {
                    pendingStart = false
                    requestProjection()
                } else {
                    pendingStart = false
                }
            }
            REQ_PROJECTION -> {
                if (resultCode == Activity.RESULT_OK && data != null) {
                    val serviceIntent = Intent(this, TranslateService::class.java).apply {
                        action = TranslateService.ACTION_START
                        putExtra(TranslateService.EXTRA_RESULT_CODE, resultCode)
                        putExtra(TranslateService.EXTRA_DATA, data)
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(serviceIntent)
                    } else {
                        startService(serviceIntent)
                    }
                    btnStart.isEnabled = false
                    btnStop.isEnabled = true
                    txtStatus.text = "翻译中…"
                } else {
                    Toast.makeText(this, "已取消屏幕共享，无法开始翻译", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun stopTranslate() {
        startService(Intent(this, TranslateService::class.java).apply { action = TranslateService.ACTION_STOP })
        btnStart.isEnabled = true
        btnStop.isEnabled = false
        txtStatus.text = "未开始"
    }

    companion object {
        private const val REQ_OVERLAY = 1001
        private const val REQ_PROJECTION = 1002
        private const val REQ_NOTIFICATION = 1003
    }
}
