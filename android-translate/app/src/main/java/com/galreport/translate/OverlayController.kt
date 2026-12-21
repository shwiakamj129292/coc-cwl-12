package com.galreport.translate

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.max

/** 识别偶尔漏一帧时，字幕先「挂住」的时长（毫秒）：到点仍没新文字才收起，避免一闪一闪。 */
private const val HIDE_GRACE_MS = 900L

/** 译文显示方式（可在悬浮菜单里切换）。 */
enum class DisplayMode(val label: String) {
    /** 字幕条贴在原文上方（默认）。 */
    ABOVE("译·上"),
    /** 字幕条贴在原文下方。 */
    BELOW("译·下"),
    /** 译文直接覆盖在原文位置上。 */
    COVER("译·盖"),
}

/** 一段已翻译好的文字及其对应原文在屏幕上的位置（像素）。 */
data class TranslatedBlock(val text: String, val box: Rect)

/**
 * 悬浮层：可拖动的悬浮球（点一下展开小菜单）+ 贴着原文显示的字幕条 / 覆盖层。
 *
 * 设计要点（对应反馈逐条优化）：
 * - 字幕条改为**自适应宽度**（文字多长就多宽），不再铺满整屏；背景默认半透明，可选「深 / 中 / 无」。
 * - 字幕条可**随手拖动**；拖动前会自动避开屏幕最顶部，不再压住顶部 UI。
 * - 悬浮球点一下弹出小菜单，暂停 / 显示方式 / 字号 / 背景 / 关闭都在里面点选。
 * - 所有悬浮窗都带 `FLAG_SECURE`，避免被本 App 自己的录屏抓到，
 *   否则会陷入「识别到自己的译文 → 再翻译 → 再显示」的乱码死循环。
 */
class OverlayController(
    private val context: Context,
    private val onTogglePause: () -> Unit,
    private val onStop: () -> Unit,
    private val onModeChanged: (DisplayMode) -> Unit = {},
) {
    private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private val metrics = context.resources.displayMetrics
    private val screenWidth = metrics.widthPixels
    private val screenHeight = metrics.heightPixels

    /** 当前显示方式。会在触摸线程（主线程）与抓屏协程线程之间读写，故加 @Volatile。 */
    @Volatile
    var mode: DisplayMode = DisplayMode.ABOVE
        private set

    /** 用户是否手动拖动过字幕条：拖过之后就不再自动定位，尊重用户自己摆的位置。 */
    private var subtitleAuto = true

    /** 字幕条最近一次显示的文本：内容没变就完全不动它，杜绝逐帧微抖造成的闪烁。 */
    private var lastSubtitleText: String? = null

    /** 进入「保留期」后的截止时刻（uptimeMillis）：期间即使没识别到文字也先挂着不隐藏。 */
    private var hideAtUptime = 0L

    /** 覆盖层最近一次渲染的内容签名，内容没变就不重绘，减少闪烁。 */
    private var lastCoverSignature: String? = null

    // ---- 译文外观（可在悬浮菜单里调整） ----
    private val fontSteps = floatArrayOf(15f, 17f, 19f, 22f, 26f)
    private val bgSteps = intArrayOf(0xE6, 0x99, 0x00)
    private val bgLabels = arrayOf("背景：深", "背景：中", "背景：无")
    private var fontIndex = 1
    private var bgIndex = 0
    private val subtitleTextSize: Float get() = fontSteps[fontIndex]
    private val coverTextSize: Float get() = (fontSteps[fontIndex] - 2f).coerceAtLeast(12f)
    private val subtitleBgColor: Int get() = Color.argb(bgSteps[bgIndex], 0, 0, 0)

    // ---- 悬浮球：点一下展开小菜单，可拖动换位置 ----
    private val ball = TextView(context).apply {
        text = "译"
        textSize = 18f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#CC6D28D9"))
        }
    }

    private lateinit var btnPause: TextView
    private lateinit var btnMode: TextView
    private lateinit var btnFont: TextView
    private lateinit var btnBg: TextView
    private lateinit var btnStop: TextView
    private lateinit var menu: LinearLayout

    private lateinit var subtitle: TextView

    /** 覆盖模式用：铺满全屏的容器，里面按原文位置摆放译文。 */
    private lateinit var coverContainer: FrameLayout

    init {
        menu = buildMenu()
        subtitle = TextView(context).apply {
            setTextColor(Color.WHITE)
            textSize = subtitleTextSize
            setPadding(dp(14), dp(10), dp(14), dp(10))
            maxWidth = screenWidth - dp(24)
            // 自适应宽度 + 最多 4 行：文字少时只有一小条，不会铺满屏幕。
            maxLines = 4
            ellipsize = TextUtils.TruncateAt.END
            background = GradientDrawable().apply {
                cornerRadius = dp(10).toFloat()
                setColor(subtitleBgColor)
            }
            visibility = View.GONE
        }
        coverContainer = FrameLayout(context).apply { visibility = View.GONE }
    }

    private val ballParams = WindowManager.LayoutParams(
        dp(52), dp(52),
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(200)
    }

    private val menuParams = WindowManager.LayoutParams(
        dp(168), WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(200)
    }

    private val subtitleParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(200)
    }

    private val coverParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.MATCH_PARENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = 0
        y = 0
    }

    fun show() {
        addIfAbsent(ball, ballParams)
        addIfAbsent(menu, menuParams)
        addIfAbsent(subtitle, subtitleParams)
        addIfAbsent(coverContainer, coverParams)
        // 悬浮球：点一下开 / 收菜单；拖动时顺手把菜单收起（免得菜单留在原地跟不上球）。
        bindDrag(ball, ballParams, onTap = { toggleMenu() }, onMove = { hideMenu() })
        // 字幕条：可随手拖动；拖过一次后就不再自动贴原文，避免和用户抢位置。
        bindDrag(subtitle, subtitleParams, onTap = {}, onMove = { subtitleAuto = false })
    }

    fun remove() {
        try { wm.removeView(ball) } catch (_: Exception) {}
        try { wm.removeView(menu) } catch (_: Exception) {}
        try { wm.removeView(subtitle) } catch (_: Exception) {}
        try { wm.removeView(coverContainer) } catch (_: Exception) {}
        handler.removeCallbacksAndMessages(null)
    }

    private fun addIfAbsent(view: View, params: WindowManager.LayoutParams) {
        if (view.parent == null) {
            try { wm.addView(view, params) } catch (_: Exception) {}
        }
    }

    /** 状态提示（准备中 / 已暂停 等）：固定显示在屏幕底部，与显示模式无关。 */
    fun setStatus(text: String) {
        handler.post {
            hideAtUptime = 0L
            lastSubtitleText = null
            lastCoverSignature = null
            coverContainer.visibility = View.GONE
            showSubtitle(text, anchor = null, below = false)
        }
    }

    /**
     * 根据当前显示模式渲染译文。传空列表表示这一帧没识别到文字。
     *
     * 防闪关键：识别偶尔漏一帧很正常，这时不立刻收起字幕，而是「挂住」HIDE_GRACE_MS 再看，
     * 避免字幕一收一现地闪；内容没变时也完全不重绘、不挪位。
     */
    fun render(blocks: List<TranslatedBlock>) {
        handler.post {
            if (blocks.isEmpty()) {
                val showing = subtitle.visibility == View.VISIBLE || coverContainer.visibility == View.VISIBLE
                if (!showing) return@post
                if (hideAtUptime == 0L) hideAtUptime = SystemClock.uptimeMillis() + HIDE_GRACE_MS
                if (SystemClock.uptimeMillis() < hideAtUptime) return@post
                hideAtUptime = 0L
                lastSubtitleText = null
                lastCoverSignature = null
                subtitle.visibility = View.GONE
                hideCover()
                return@post
            }
            hideAtUptime = 0L
            when (mode) {
                DisplayMode.COVER -> renderCover(blocks)
                DisplayMode.ABOVE -> {
                    hideCover()
                    val anchorTop = blocks.minByOrNull { it.box.top }?.box?.top
                    showSubtitle(blocks.joinToString("\n") { it.text }, anchorTop, below = false)
                }
                DisplayMode.BELOW -> {
                    hideCover()
                    val anchorBottom = blocks.maxByOrNull { it.box.bottom }?.box?.bottom
                    showSubtitle(blocks.joinToString("\n") { it.text }, anchorBottom, below = true)
                }
            }
        }
    }

    /** 覆盖模式下「偷看」原文时临时隐藏覆盖层（见 TranslateService 的抓帧逻辑）。 */
    fun setCoverVisible(visible: Boolean) {
        handler.post { coverContainer.visibility = if (visible) View.VISIBLE else View.GONE }
    }

    fun setPaused(paused: Boolean) {
        handler.post { btnPause.text = if (paused) "▶ 继续" else "⏸ 暂停" }
    }

    // ---------------- 悬浮球菜单 ----------------

    private fun buildMenu(): LinearLayout {
        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(Color.parseColor("#E6121A2B"))
            }
            visibility = View.GONE
        }
        btnPause = card.menuItem("⏸ 暂停").also { it.setOnClickListener { onTogglePause() } }
        btnMode = card.menuItem("显示：${mode.label}").also { it.setOnClickListener { cycleMode() } }
        btnFont = card.menuItem("字号 ${subtitleTextSize.toInt()}").also { it.setOnClickListener { cycleFont() } }
        btnBg = card.menuItem(bgLabels[bgIndex]).also { it.setOnClickListener { cycleBg() } }
        btnStop = card.menuItem("✕ 关闭翻译", danger = true).also {
            it.setOnClickListener {
                hideMenu()
                onStop()
            }
        }
        return card
    }

    private fun LinearLayout.menuItem(label: String, danger: Boolean = false): TextView {
        val tv = TextView(context).apply {
            text = label
            setTextColor(Color.WHITE)
            textSize = 13f
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = GradientDrawable().apply {
                cornerRadius = dp(9).toFloat()
                setColor(if (danger) Color.parseColor("#66DC2626") else Color.parseColor("#33FFFFFF"))
            }
            isClickable = true
        }
        addView(
            tv,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(6) }
        )
        return tv
    }

    private fun toggleMenu() {
        if (menu.visibility == View.VISIBLE) hideMenu() else showMenu()
    }

    private fun showMenu() {
        menu.visibility = View.VISIBLE
        // 菜单刚变可见时还没量出高度，等一帧拿到真实尺寸后再定位。
        menu.post {
            positionMenu()
            try { wm.updateViewLayout(menu, menuParams) } catch (_: Exception) {}
        }
    }

    private fun hideMenu() {
        menu.visibility = View.GONE
    }

    /** 菜单贴在悬浮球右侧显示，并保证不会跑出屏幕。 */
    private fun positionMenu() {
        val ballWidth = if (ball.width > 0) ball.width else dp(52)
        var x = ballParams.x + ballWidth + dp(8)
        var y = ballParams.y
        val menuWidth = if (menu.width > 0) menu.width else dp(168)
        val menuHeight = if (menu.height > 0) menu.height else dp(240)
        if (x + menuWidth > screenWidth - dp(8)) x = (screenWidth - menuWidth - dp(8)).coerceAtLeast(dp(4))
        if (y + menuHeight > screenHeight - dp(8)) y = (screenHeight - menuHeight - dp(8)).coerceAtLeast(dp(4))
        menuParams.x = x.coerceAtLeast(0)
        menuParams.y = y.coerceAtLeast(0)
    }

    private fun cycleMode() {
        mode = when (mode) {
            DisplayMode.ABOVE -> DisplayMode.BELOW
            DisplayMode.BELOW -> DisplayMode.COVER
            DisplayMode.COVER -> DisplayMode.ABOVE
        }
        btnMode.text = "显示：${mode.label}"
        if (mode != DisplayMode.COVER) hideCover()
        lastSubtitleText = null   // 显示方式变了，下一帧按新位置重排
        onModeChanged(mode)
    }

    private fun cycleFont() {
        fontIndex = (fontIndex + 1) % fontSteps.size
        btnFont.text = "字号 ${subtitleTextSize.toInt()}"
        subtitle.textSize = subtitleTextSize
        lastSubtitleText = null   // 字号变了，下一帧按新尺寸重排
    }

    private fun cycleBg() {
        bgIndex = (bgIndex + 1) % bgSteps.size
        btnBg.text = bgLabels[bgIndex]
        subtitle.background = GradientDrawable().apply {
            cornerRadius = dp(10).toFloat()
            setColor(subtitleBgColor)
        }
        // 背景透明度变了，覆盖层下次也要按新背景重绘。
        lastCoverSignature = null
    }

    private fun hideCover() {
        lastCoverSignature = null
        coverContainer.visibility = View.GONE
    }

    /**
     * 字幕条定位：宽度自适应、水平居中，纵向贴在原文上方/下方；
     * 自动定位时避开屏幕最顶部（minY），不再压住顶部 UI。
     */
    private fun showSubtitle(text: String, anchor: Int?, below: Boolean) {
        if (text.isBlank()) {
            subtitle.visibility = View.GONE
            lastSubtitleText = null
            return
        }
        // 内容一模一样：直接返回，不重设文本、不重新定位。OCR 每帧的几个像素抖动不再引起闪烁。
        if (subtitle.visibility == View.VISIBLE && text == lastSubtitleText) return
        lastSubtitleText = text
        subtitle.text = text
        subtitle.visibility = View.VISIBLE

        // 用户已经手动挪过字幕条，就不再自动改它的位置。
        if (!subtitleAuto) return

        subtitle.post {
            val w = subtitle.width
            val h = subtitle.height
            val x = ((screenWidth - w) / 2)
                .coerceIn(dp(8), (screenWidth - w - dp(8)).coerceAtLeast(dp(8)))
            val yRaw = when {
                anchor == null -> screenHeight - h - dp(90)      // 状态提示：贴屏幕底部
                below -> anchor + dp(10)                          // 原文下方
                else -> anchor - h - dp(10)                       // 原文上方
            }
            val minY = dp(56)
            val maxY = (screenHeight - h - dp(16)).coerceAtLeast(minY)
            subtitleParams.x = x
            subtitleParams.y = yRaw.coerceIn(minY, maxY)
            try { wm.updateViewLayout(subtitle, subtitleParams) } catch (_: Exception) {}
        }
    }

    private fun renderCover(blocks: List<TranslatedBlock>) {
        subtitle.visibility = View.GONE
        lastSubtitleText = null
        // 位置按 8px 取整后再做签名：OCR 每帧几个像素的抖动不再触发整屏重绘，消除覆盖模式的闪烁。
        val signature = blocks.joinToString("|") {
            "${it.box.left / 8},${it.box.top / 8},${it.box.width() / 8},${it.text}"
        }
        if (signature == lastCoverSignature && coverContainer.visibility == View.VISIBLE) return
        lastCoverSignature = signature

        // 覆盖模式要盖住原文，背景至少留一档不透明，保证译文可读。
        val coverColor = Color.argb(max(bgSteps[bgIndex], 0xB3), 0, 0, 0)

        coverContainer.removeAllViews()
        blocks.forEach { block ->
            val tv = TextView(context).apply {
                text = block.text
                setTextColor(Color.WHITE)
                textSize = coverTextSize
                setPadding(dp(6), dp(2), dp(6), dp(2))
                background = GradientDrawable().apply {
                    cornerRadius = dp(4).toFloat()
                    setColor(coverColor)
                }
            }
            val lp = FrameLayout.LayoutParams(
                max(block.box.width(), dp(40)),
                FrameLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                leftMargin = block.box.left.coerceAtLeast(0)
                topMargin = block.box.top.coerceAtLeast(0)
            }
            coverContainer.addView(tv, lp)
        }
        coverContainer.visibility = View.VISIBLE
    }

    private fun bindDrag(
        view: View,
        params: WindowManager.LayoutParams,
        onTap: () -> Unit,
        onLongPress: (() -> Unit)? = null,
        onMove: (() -> Unit)? = null,
    ) {
        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        var longFired = false
        val longPress = Runnable {
            longFired = true
            onLongPress?.invoke()
        }

        view.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    longFired = false
                    if (onLongPress != null) handler.postDelayed(longPress, 600)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 12 || abs(dy) > 12) {
                        if (!moved) onMove?.invoke()
                        moved = true
                        handler.removeCallbacks(longPress)
                    }
                    params.x = startX + dx
                    params.y = startY + dy
                    try { wm.updateViewLayout(v, params) } catch (_: Exception) {}
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    handler.removeCallbacks(longPress)
                    if (!moved && !longFired) onTap()
                    true
                }
                else -> false
            }
        }
    }

    private fun secureFlags(base: Int): Int = base or WindowManager.LayoutParams.FLAG_SECURE

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

    private fun dp(value: Int): Int =
        (value * context.resources.displayMetrics.density).toInt()
}
