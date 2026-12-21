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
import androidx.core.app.NotificationManagerCompat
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
import java.util.LinkedHashMap
import java.util.concurrent.TimeUnit
import kotlin.math.max

/**
 * 抓屏 → 端侧 OCR（日文）→ 翻译（日→中）→ 悬浮字幕条。
 *
 * 翻译优先走在线大模型（在设置里开启「在线翻译」时），质量明显好于离线包；
 * 未开启 / 没网 / 调用失败时，自动回退到端侧离线模型（首次使用下载约 30MB，之后可离线）。
 * OCR 始终在本机端侧完成。
 */
class TranslateService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var captureJob: Job? = null

    /** 覆盖模式下上一次「偷看」原文的时刻，用于限制刷新频率，避免频繁闪烁。 */
    private var lastPeekAt = 0L

    /** 上一帧识别到的原文签名：与这一帧完全相同就跳过翻译与重绘。 */
    private var lastSourceSignature: String? = null

    /** 已写进通知栏的引擎状态，变化时才更新通知，避免频繁打扰。 */
    private var lastNotifiedEngine: String? = null

    /** 原文 → 译文 的 LRU 小缓存：同一句不重复翻译，省电，译文也不会在帧之间来回抖。 */
    private val translationCache = object : LinkedHashMap<String, String>(64, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>): Boolean =
            size > CACHE_SIZE
    }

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
        lastEngine = null
        lastNotifiedEngine = null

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
                    val blocks = filterProminent(recognize(bitmap))
                    val signature = blocks.joinToString("|") { it.text }
                    if (blocks.isNotEmpty() && signature == lastSourceSignature) {
                        // 画面文字没变：不重复翻译、不重绘，既省电又避免译文在帧之间来回跳。
                        continue
                    }
                    lastSourceSignature = signature
                    // 逐段翻译：人物名字、台词各自一段，字幕里换行分开，不会糊成一团。
                    val translated = ArrayList<TranslatedBlock>(blocks.size)
                    for (block in blocks) {
                        val chinese = runCatching { translateText(block.text) }.getOrDefault("")
                        // 译文必须含中文；不含说明原文并非日文（多半是 UI / 光标噪声），丢弃。
                        if (chinese.isNotBlank() && containsChinese(chinese)) {
                            translated.add(TranslatedBlock(chinese, block.box))
                        }
                    }
                    // 没识别到文字时也把空结果传下去，让悬浮层把残留的旧译文收起来。
                    withContext(Dispatchers.Main) { overlay?.render(translated) }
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
        // 覆盖层只藏很短的一瞬（约 150ms）就盖回去：既拿到「露出原文」的画面，又尽量减少晃眼。
        repeat(2) {
            frame?.recycle()
            delay(75)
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
     *
     * 这里还会过滤掉一批「噪声块」：不含假名/汉字的纯英文与数字串（游戏里的按钮、版本号等）、
     * 过小的噪点、以及占了大半屏的误合并块——它们是译文里出现乱码的主要来源。
     */
    private fun recognize(bitmap: Bitmap): List<OcrBlock> {
        val scaled = downscale(bitmap)
        val scale = if (scaled === bitmap) 1f else scaled.width.toFloat() / bitmap.width
        val result = try {
            Tasks.await(recognizer.process(InputImage.fromBitmap(scaled, 0)), 8, TimeUnit.SECONDS)
        } finally {
            if (scaled !== bitmap) scaled.recycle()
        }
        val minHeight = (scaled.height * 0.008f).toInt().coerceAtLeast(6)
        val maxHeight = (scaled.height * 0.6f).toInt()
        return result.textBlocks
            .mapNotNull { block ->
                val text = normalize(block.text)
                val box = block.boundingBox
                when {
                    text.isBlank() || box == null -> null
                    !hasJapanese(text) -> null
                    box.height() < minHeight || box.height() > maxHeight -> null
                    else -> OcrBlock(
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
            .distinctBy { it.text }
    }

    /**
     * 只保留「主要文字」：以最大文字块的高度为基准，丢掉明显更小的块。
     *
     * 游戏旁边常挂着文件窗口、设置菜单、日期这些小字，若一起翻译就会糊出一片无关字幕，
     * 覆盖模式下更会满屏小黑框乱闪。对白 / 人名这类主要文字的字号明显更大，按高度一筛就能留下。
     */
    private fun filterProminent(blocks: List<OcrBlock>): List<OcrBlock> {
        if (blocks.size <= 1) return blocks
        val maxHeight = blocks.maxOf { it.box.height() }
        val threshold = (maxHeight * 0.45f).toInt().coerceAtLeast(1)
        return blocks.filter { it.box.height() >= threshold }
    }

    /** 去掉控制字符、合并折行、压缩多余空白，避免把不可见字符或断行一起送去翻译。 */
    private fun normalize(raw: String): String {
        val noCtrl = raw.replace(Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]+"), "")
        return joinWrappedLines(noCtrl)
            .replace(Regex("[\\u3000\\s]+"), " ")
            .trim()
    }

    /**
     * 合并排版折行：日文的换行多半只是「一行放不下」，直接连起来翻译更通顺；
     * 但英文/数字之间的换行要保留一个空格，否则单词会粘在一起。
     */
    private fun joinWrappedLines(raw: String): String {
        val sb = StringBuilder()
        val chars = raw.toCharArray()
        for (i in chars.indices) {
            val c = chars[i]
            if (c == '\n' || c == '\r') {
                val prev = sb.lastOrNull()
                val next = chars.getOrNull(i + 1)
                val japaneseWrap = prev != null && next != null && prev.code > 127 && next.code > 127
                if (!japaneseWrap && sb.isNotEmpty() && sb.last() != ' ') sb.append(' ')
            } else {
                sb.append(c)
            }
        }
        return sb.toString()
    }

    /**
     * 是否含日文（假名 / 汉字）：不含则基本是游戏 UI 的英文数字噪声，直接丢弃。
     *
     * 还要求日文字符数不少于拉丁字母/数字数——挡住「只有一个假名字符混在英文里」的误识别：
     * 界面按钮、光标常被 OCR 认成这种块，翻出来就是一串乱码，还会盖住原本没有文字的地方。
     */
    private fun hasJapanese(text: String): Boolean {
        var japanese = 0
        var latinOrDigit = 0
        for (ch in text) {
            val c = ch.code
            when {
                c in 0x3040..0x30FF -> japanese++      // 平假名 + 片假名
                c in 0x4E00..0x9FFF -> japanese++      // 汉字
                c in 0xFF66..0xFF9D -> japanese++      // 半角片假名
                ch == '々' -> japanese++
                c in 0x0030..0x0039 -> latinOrDigit++  // 数字
                c in 0x0041..0x005A -> latinOrDigit++  // 大写字母
                c in 0x0061..0x007A -> latinOrDigit++  // 小写字母
            }
        }
        return japanese >= 1 && japanese >= latinOrDigit
    }

    /** 长边超过 1920 时等比缩小，减少识别耗时（分辨率过高对日文小字提升有限）。 */
    private fun downscale(source: Bitmap): Bitmap {
        val maxSide = max(source.width, source.height)
        if (maxSide <= 1920) return source
        val scale = 1920f / maxSide
        val width = (source.width * scale).toInt().coerceAtLeast(1)
        val height = (source.height * scale).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(source, width, height, true)
    }

    /**
     * 翻译一句（带缓存）：优先走在线大模型（质量好），不可用 / 失败时回退到端侧离线模型。
     * 同一句只翻一次；结果再做一次中文排版清理。
     */
    private suspend fun translateText(text: String): String {
        translationCache[text]?.let { return it }
        val online = runCatching { OnlineTranslator.translate(this, text) }.getOrNull()
        val usedOnline = !online.isNullOrBlank()
        val raw = if (usedOnline) {
            online!!
        } else {
            runCatching { Tasks.await(translator.translate(text), 10, TimeUnit.SECONDS) }.getOrDefault("")
        }
        markEngine(usedOnline)
        val result = postProcess(raw)
        if (result.isNotBlank()) translationCache[text] = result
        return result
    }

    /**
     * 记录「最近一次实际用的是在线还是离线」，并同步到通知栏。
     * 这样用户拉下通知栏就能一眼看出在线翻译有没有真正生效，不用猜。
     */
    private fun markEngine(onlineOk: Boolean) {
        val label = when {
            onlineOk -> "在线翻译生效"
            OnlineTranslator.isEnabled(this) -> "在线翻译没成功 · 已回退离线"
            else -> "离线翻译（未开启在线）"
        }
        lastEngine = label
        if (label != lastNotifiedEngine) {
            lastNotifiedEngine = label
            runCatching { NotificationManagerCompat.from(this).notify(NOTIF_ID, buildNotification()) }
        }
    }

    /** 译文是否含中文（汉字）：用来挡掉「原文其实不是日文」的误翻（界面字样被翻成一串乱码英文时丢弃）。 */
    private fun containsChinese(text: String): Boolean = text.any { it.code in 0x4E00..0x9FFF }

    /** 译文排版清理：去掉控制字符；中文之间不留空格；压缩多余空白。 */
    private fun postProcess(raw: String): String {
        var s = raw.replace(Regex("[\\u0000-\\u001F\\u007F]+"), " ").trim()
        // 汉字/全角标点之间不保留空格（端侧翻译偶尔会塞空格进来，读起来很别扭）。
        val cjk = "[\\u4E00-\\u9FFF\\u3000-\\u303F\\uFF00-\\uFFEF]"
        s = s.replace(Regex("(?<=$cjk) +(?=$cjk)"), "")
        return s.replace(Regex("[\\u3000\\s]+"), " ").trim()
    }

    /** 一段识别到的文字及其在屏幕上的位置（像素，已从缩放图还原）。 */
    private data class OcrBlock(val text: String, val box: Rect)

    override fun onDestroy() {
        running = false
        paused = false
        lastEngine = null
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
            .setContentText(lastEngine ?: "画面文字正在实时翻译成中文")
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

        /** 覆盖模式下两次「偷看」原文的最小间隔（毫秒）：拉长一点，减少「露原文」的晃眼次数。 */
        private const val COVER_REFRESH_MS = 2200L

        /** 译文缓存上限（条）。 */
        private const val CACHE_SIZE = 256

        /** 供主界面查询当前是否在翻译 / 是否已暂停。 */
        @Volatile
        var running = false
        @Volatile
        var paused = false

        /** 最近一次实际使用的翻译引擎（在线 / 离线），供主界面与通知栏展示「在线翻译到底有没有生效」。 */
        @Volatile
        var lastEngine: String? = null
    }
}
