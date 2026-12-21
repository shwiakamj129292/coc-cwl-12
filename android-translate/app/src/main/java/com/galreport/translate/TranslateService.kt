package com.galreport.translate

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit
import kotlin.math.max

/**
 * 抓屏 → 端侧 OCR（日文）→ 端侧翻译（日→中）→ 悬浮字幕条。
 *
 * 全程在本机离线完成（翻译模型首次使用时下载一次，之后可离线）。
 */
class TranslateService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var captureJob: Job? = null

    /** 覆盖模式下上一次「偷看」原文的时刻，用于限制刷新频率，避免频繁闪烁。 */
    private var lastPeekAt = 0L

    private var projection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var overlay: OverlayController? = null

    private val recognizer by lazy {
        TextRecognition.getClient(JapaneseTextRecognizerOptions.Builder().build())
    }
    private val translator: Translator by lazy {
        Translation.getClient(
            TranslatorOptions.Builder()
                .setSourceLanguage(TranslateLanguage.JAPANESE)
                .setTargetLanguage(TranslateLanguage.CHINESE)
                .build()
        )
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> stopSelf()
            ACTION_START -> {
                // 用 startForegroundService 启动的服务必须尽快 startForeground，否则会被系统判为 ANR。
                startForegroundCompat()
                @Suppress("DEPRECATION")
                val data: Intent? = intent.getParcelableExtra(EXTRA_DATA)
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
                if (data == null) stopSelf() else startTranslation(resultCode, data)
            }
        }
        return START_NOT_STICKY
    }

    private fun startTranslation(resultCode: Int, data: Intent) {
        running = true
        paused = false

        if (overlay == null) {
            overlay = OverlayController(
                context = this,
                onTogglePause = { togglePause() },
                onStop = { stopSelf() },
            ).also { it.show() }
        }
        overlay?.setPaused(false)
        overlay?.setStatus("正在准备翻译模型…")

        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val mp = try {
            manager.getMediaProjection(resultCode, data)
        } catch (_: Exception) {
            null
        }
        if (mp == null) {
            overlay?.setStatus("无法启动屏幕捕获，请重新授权")
            running = false
            return
        }
        projection = mp

        val callback = object : MediaProjection.Callback() {
            override fun onStop() = stopSelf()
        }
        projectionCallback = callback
        mp.registerCallback(callback, Handler(Looper.getMainLooper()))

        val metrics = resources.displayMetrics
        val width = metrics.widthPixels
        val height = metrics.heightPixels
        val density = metrics.densityDpi

        val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        imageReader = reader
        virtualDisplay = mp.createVirtualDisplay(
            "gal-translate",
            width,
            height,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            null
        )

        startCaptureLoop()
    }

    private fun togglePause() {
        paused = !paused
        overlay?.setPaused(paused)
        if (paused) overlay?.setStatus("已暂停")
    }

    private fun startCaptureLoop() {
        captureJob?.cancel()
        captureJob = scope.launch {
            if (!prepareModel()) {
                withContext(Dispatchers.Main) { overlay?.setStatus("翻译模型下载失败，请联网后重试") }
                return@launch
            }
            withContext(Dispatchers.Main) { overlay?.setStatus("模型就绪，正在识别画面…") }

            while (isActive) {
                if (paused) {
                    delay(250)
                    continue
                }

                val cover = overlay?.mode == DisplayMode.COVER
                val now = System.currentTimeMillis()
                if (cover && now - lastPeekAt < COVER_REFRESH_MS) {
                    // 覆盖层正盖着原文：这一轮不识别，丢一帧保持抓屏管线畅通即可。
                    grabFrame()?.recycle()
                    delay(200)
                    continue
                }

                val bitmap = if (cover) peekUncovered() else grabFrame()
                if (bitmap == null) {
                    delay(120)
                    continue
                }
                lastPeekAt = now

                try {
                    val blocks = recognize(bitmap)
                    if (blocks.isNotEmpty()) {
                        // 逐段翻译：人物名字、台词各自一段，字幕里换行分开，不会糊成一团。
                        val translated = blocks.mapNotNull { block ->
                            val chinese = runCatching { translateText(block.text) }.getOrDefault("")
                            if (chinese.isBlank()) null else TranslatedBlock(chinese, block.box)
                        }
                        if (translated.isNotEmpty()) {
                            withContext(Dispatchers.Main) { overlay?.render(translated) }
                        }
                    }
                } catch (_: Exception) {
                    // 单帧失败不影响后续帧，继续循环。
                } finally {
                    bitmap.recycle()
                }
                delay(if (cover) 200 else 350)
            }
        }
    }

    /**
     * 覆盖模式专用：先临时隐藏覆盖层、丢掉几帧，拿到一张「露出原文」的画面，再把覆盖层盖回去。
     * 覆盖层是安全窗口（FLAG_SECURE），盖着的时候抓到的画面是全黑的，所以必须这样「偷看」。
     */
    private suspend fun peekUncovered(): Bitmap? {
        withContext(Dispatchers.Main) { overlay?.setCoverVisible(false) }
        var frame: Bitmap? = null
        repeat(3) {
            frame?.recycle()
            delay(70)
            frame = grabFrame()
        }
        withContext(Dispatchers.Main) { overlay?.setCoverVisible(true) }
        return frame
    }

    /** 首次使用时下载日→中翻译模型（约 30MB），之后即可离线翻译。 */
    private suspend fun prepareModel(): Boolean = withContext(Dispatchers.IO) {
        try {
            Tasks.await(
                translator.downloadModelIfNeeded(DownloadConditions.Builder().build()),
                180,
                TimeUnit.SECONDS
            )
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun grabFrame(): Bitmap? {
        val reader = imageReader ?: return null
        val image = try { reader.acquireLatestImage() } catch (_: Exception) { null } ?: return null
        return try {
            imageToBitmap(image)
        } catch (_: Exception) {
            null
        } finally {
            try { image.close() } catch (_: Exception) {}
        }
    }

    /** 把 ImageReader 的一帧转成 Bitmap（处理 rowStride 的对齐填充）。 */
    private fun imageToBitmap(image: Image): Bitmap {
        val plane = image.planes[0]
        val pixelStride = plane.pixelStride
        val rowStride = plane.rowStride
        val rowPadding = rowStride - pixelStride * image.width
        val fullWidth = image.width + rowPadding / pixelStride
        val full = Bitmap.createBitmap(fullWidth, image.height, Bitmap.Config.ARGB_8888)
        full.copyPixelsFromBuffer(plane.buffer)
        return if (fullWidth == image.width) {
            full
        } else {
            val cropped = Bitmap.createBitmap(full, 0, 0, image.width, image.height)
            full.recycle()
            cropped
        }
    }

    /**
     * 识别画面中的每一段文字（一行/一个文字块），连同它在屏幕上的位置一起返回。
     *
     * 逐段返回而不是拼成一整串，是为了让「人物名字」和「台词」等相邻但无关的段落分开，
     * 翻译时不会糊成一段；位置信息用于把底部字幕条自动贴到原文上方。
     */
    private fun recognize(bitmap: Bitmap): List<OcrBlock> {
        val scaled = downscale(bitmap)
        val scale = if (scaled === bitmap) 1f else scaled.width.toFloat() / bitmap.width
        val result = try {
            Tasks.await(recognizer.process(InputImage.fromBitmap(scaled, 0)), 8, TimeUnit.SECONDS)
        } finally {
            if (scaled !== bitmap) scaled.recycle()
        }
        return result.textBlocks.mapNotNull { block ->
            val text = block.text.trim()
            val box = block.boundingBox
            if (text.isBlank() || box == null) {
                null
            } else {
                OcrBlock(
                    text = text,
                    box = Rect(
                        (box.left / scale).toInt(),
                        (box.top / scale).toInt(),
                        (box.right / scale).toInt(),
                        (box.bottom / scale).toInt()
                    )
                )
            }
        }
    }

    /** 长边超过 1600 时等比缩小，减少识别耗时（分辨率过高对日文小字提升有限）。 */
    private fun downscale(source: Bitmap): Bitmap {
        val maxSide = max(source.width, source.height)
        if (maxSide <= 1600) return source
        val scale = 1600f / maxSide
        val width = (source.width * scale).toInt().coerceAtLeast(1)
        val height = (source.height * scale).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(source, width, height, true)
    }

    private fun translateText(text: String): String =
        Tasks.await(translator.translate(text), 10, TimeUnit.SECONDS).trim()

    /** 一段识别到的文字及其在屏幕上的位置（像素，已从缩放图还原）。 */
    private data class OcrBlock(val text: String, val box: Rect)

    override fun onDestroy() {
        running = false
        paused = false
        captureJob?.cancel()
        captureJob = null

        try { virtualDisplay?.release() } catch (_: Exception) {}
        virtualDisplay = null
        try { imageReader?.close() } catch (_: Exception) {}
        imageReader = null

        projectionCallback?.let { cb -> try { projection?.unregisterCallback(cb) } catch (_: Exception) {} }
        projectionCallback = null
        try { projection?.stop() } catch (_: Exception) {}
        projection = null

        overlay?.remove()
        overlay = null

        scope.cancel()
        try { recognizer.close() } catch (_: Exception) {}
        try { translator.close() } catch (_: Exception) {}

        stopForegroundCompat()
        super.onDestroy()
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(CHANNEL_ID, "实时翻译", NotificationManager.IMPORTANCE_LOW)
            nm.createNotificationChannel(channel)
        }
    }

    private fun startForegroundCompat() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIF_ID, notification)
        }
    }

    private fun stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
    }

    private fun buildNotification(): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("实时翻译运行中")
            .setContentText("画面文字正在实时翻译成中文")
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    companion object {
        const val ACTION_START = "com.galreport.translate.action.START"
        const val ACTION_STOP = "com.galreport.translate.action.STOP"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_DATA = "data"

        private const val CHANNEL_ID = "gal_translate"
        private const val NOTIF_ID = 1

        /** 覆盖模式下两次「偷看」原文的最小间隔（毫秒）。 */
        private const val COVER_REFRESH_MS = 1400L

        /** 供主界面查询当前是否在翻译 / 是否已暂停。 */
        @Volatile
        var running = false
        @Volatile
        var paused = false
    }
}
