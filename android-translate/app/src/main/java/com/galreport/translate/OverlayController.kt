package com.galreport.translate

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.max

/** 译文显示方式（在悬浮球的小面板里切换）。 */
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
 * 悬浮层：
 * - 一个可拖动的悬浮球，点一下弹出小面板；面板里有「暂停/继续、译·上/下/盖、停止并退出」。
 * - 字幕条 / 覆盖层按所选方式显示译文。
 *
 * 所有悬浮窗都带 `FLAG_SECURE`，避免被本 App 自己的录屏（MediaProjection）抓到，
 * 否则会陷入「识别到自己的译文 → 再翻译 → 再显示」的乱码死循环。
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

    /** 覆盖层最近一次渲染的内容签名，内容没变就不重绘，减少闪烁。 */
    private var lastCoverSignature: String? = null

    /** 用户是否手动拖过字幕条：拖过之后不再自动贴到原文位置，避免又跳回去挡住画面。 */
    private var userPositioned = false

    /** 悬浮球：点开小面板。 */
    private val ball = TextView(context).apply {
        text = "译"
        textSize = 20f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#CC6D28D9"))
        }
    }

    /** 悬浮球弹出的小面板（暂停 / 显示方式 / 停止）。 */
    private val panel = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(10), dp(10), dp(10), dp(10))
        background = GradientDrawable().apply {
            cornerRadius = dp(14).toFloat()
            setColor(Color.parseColor("#F21F2937"))
        }
        visibility = View.GONE
    }

    private val pauseItem = panelChip("⏸ 暂停")
    private val stopItem = panelChip("⏹ 停止并退出")
    private val modeRow = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
    private val modeChips = LinkedHashMap<DisplayMode, TextView>()

    private val subtitle = TextView(context).apply {
        setTextColor(Color.WHITE)
        textSize = 16f
        // 黑底只包住文字本身，四周仅留少量内边距，尽量少遮画面；半透明、圆角。
        setPadding(dp(12), dp(6), dp(12), dp(6))
        background = GradientDrawable().apply {
            cornerRadius = dp(10).toFloat()
            setColor(Color.parseColor("#B3000000"))
        }
        // 段落之间留出间距，名字与台词更分明（配合 TranslateService 的逐段换行）。
        setLineSpacing(dp(3).toFloat(), 1f)
        // 最宽不超过屏宽 92%，太长自动换行，不再拉成整屏黑条。
        maxWidth = (screenWidth * 0.92f).toInt()
        // 兜底：即便出现异常文本，字幕条也最多占 4 行，不会铺满整屏。
        maxLines = 4
        ellipsize = TextUtils.TruncateAt.END
        visibility = View.GONE
    }

    /** 覆盖模式用：铺满全屏的容器，里面按原文位置摆放译文。 */
    private val coverContainer = FrameLayout(context).apply { visibility = View.GONE }

    private val ballParams = WindowManager.LayoutParams(
        dp(52), dp(52),
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(200)
    }

    private val panelParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(264)
    }

    private val subtitleParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        // 不设 NOT_TOUCHABLE：字幕条可拖动，挡到画面时能直接拖走。
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = 0
        y = dp(400)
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

    init {
        panel.addView(pauseItem)
        DisplayMode.values().forEach { m ->
            val chip = panelChip(m.label)
            chip.setOnClickListener { setMode(m) }
            modeChips[m] = chip
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { rightMargin = dp(6) }
            modeRow.addView(chip, lp)
        }
        panel.addView(modeRow)
        panel.addView(stopItem)

        pauseItem.setOnClickListener { onTogglePause() }
        stopItem.setOnClickListener { onStop() }
        updateModeChips()
    }

    fun show() {
        addIfAbsent(ball, ballParams)
        addIfAbsent(panel, panelParams)
        addIfAbsent(subtitle, subtitleParams)
        addIfAbsent(coverContainer, coverParams)
        bindBall()
        bindSubtitle()
    }

    fun remove() {
        try { wm.removeView(ball) } catch (_: Exception) {}
        try { wm.removeView(panel) } catch (_: Exception) {}
        try { wm.removeView(subtitle) } catch (_: Exception) {}
        try { wm.removeView(coverContainer) } catch (_: Exception) {}
        handler.removeCallbacksAndMessages(null)
    }

    private fun addIfAbsent(view: View, params: WindowManager.LayoutParams) {
        if (view.parent == null) {
            try { wm.addView(view, params) } catch (_: Exception) {}
        }
    }

    /** 状态提示（准备中 / 已暂停 等）：固定显示在底部字幕条，与显示模式无关。 */
    fun setStatus(text: String) {
        handler.post {
            lastCoverSignature = null
            coverContainer.visibility = View.GONE
            showSubtitle(text, anchor = null, below = false)
        }
    }

    /** 根据当前显示模式渲染译文。 */
    fun render(blocks: List<TranslatedBlock>) {
        if (blocks.isEmpty()) return
        handler.post {
            when (mode) {
                DisplayMode.COVER -> renderCover(blocks)
                DisplayMode.ABOVE -> {
                    hideCover()
                    val anchorTop = blocks.maxByOrNull { it.box.bottom }?.box?.top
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
        handler.post {
            pauseItem.text = if (paused) "▶ 继续" else "⏸ 暂停"
            ball.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(if (paused) "#CC64748B" else "#CC6D28D9"))
            }
        }
    }

    private fun setMode(target: DisplayMode) {
        if (mode == target) return
        mode = target
        // 换显示方式后重新自动定位（清掉用户拖动的固定位置）。
        userPositioned = false
        updateModeChips()
        if (target != DisplayMode.COVER) hideCover()
        onModeChanged(target)
    }

    private fun updateModeChips() {
        modeChips.forEach { (m, chip) ->
            val selected = m == mode
            chip.background = GradientDrawable().apply {
                cornerRadius = dp(10).toFloat()
                setColor(Color.parseColor(if (selected) "#CC0E7490" else "#337E8A99"))
            }
            chip.alpha = if (selected) 1f else 0.85f
        }
    }

    private fun togglePanel() {
        if (panel.visibility == View.VISIBLE) {
            panel.visibility = View.GONE
        } else {
            positionPanel()
            panel.visibility = View.VISIBLE
        }
    }

    private fun hidePanel() {
        if (panel.visibility == View.VISIBLE) panel.visibility = View.GONE
    }

    /** 让小面板贴着悬浮球展开，并保证不超出屏幕。 */
    private fun positionPanel() {
        val x = (ballParams.x + dp(8)).coerceIn(dp(8), max(dp(8), screenWidth - dp(220)))
        val y = (ballParams.y + dp(52) + dp(8)).coerceIn(dp(8), max(dp(8), screenHeight - dp(220)))
        panelParams.x = x
        panelParams.y = y
        try { wm.updateViewLayout(panel, panelParams) } catch (_: Exception) {}
    }

    private fun hideCover() {
        lastCoverSignature = null
        coverContainer.visibility = View.GONE
    }

    private fun showSubtitle(text: String, anchor: Int?, below: Boolean) {
        if (text.isBlank()) {
            subtitle.visibility = View.GONE
            return
        }
        subtitle.text = text
        subtitle.visibility = View.VISIBLE
        // 用户手动拖走后，只更新文案、不再自动挪位置，免得又跳回去挡住原文。
        if (userPositioned) return
        subtitle.post { positionSubtitleAuto(anchor, below) }
    }

    /**
     * 默认把字幕条水平居中，并贴到原文上方（ABOVE）或下方（BELOW）。
     * 贴不到就退回到靠近屏幕底部的位置。用 TOP|START 直接给像素坐标，
     * 字幕条宽度收窄到刚好包住文字，不再拉成整屏黑条。
     */
    private fun positionSubtitleAuto(anchor: Int?, below: Boolean) {
        val w = subtitle.width
        val h = subtitle.height
        if (w <= 0 || h <= 0) return
        val maxX = (screenWidth - w).coerceAtLeast(0)
        val maxY = (screenHeight - h).coerceAtLeast(0)
        val fallbackY = (screenHeight - h - dp(80)).coerceAtLeast(0)
        subtitleParams.gravity = Gravity.TOP or Gravity.START
        subtitleParams.x = (maxX / 2).coerceIn(0, maxX)
        subtitleParams.y = if (anchor != null && anchor > 0) {
            val target = if (below) anchor + dp(12) else anchor - h - dp(12)
            target.coerceIn(0, maxY)
        } else {
            fallbackY
        }
        try { wm.updateViewLayout(subtitle, subtitleParams) } catch (_: Exception) {}
    }

    /** 字幕条可拖动：挡到画面时直接拖走；拖过之后不再自动贴原文。 */
    private fun bindSubtitle() {
        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0

        subtitle.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = subtitleParams.x
                    startY = subtitleParams.y
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 8 || abs(dy) > 8) userPositioned = true
                    subtitleParams.x = startX + dx
                    subtitleParams.y = startY + dy
                    try { wm.updateViewLayout(v, subtitleParams) } catch (_: Exception) {}
                    true
                }
                else -> false
            }
        }
    }

    private fun renderCover(blocks: List<TranslatedBlock>) {
        subtitle.visibility = View.GONE
        val signature = blocks.joinToString("|") { "${it.box.left},${it.box.top},${it.box.width()},${it.text}" }
        if (signature == lastCoverSignature && coverContainer.visibility == View.VISIBLE) return
        lastCoverSignature = signature

        coverContainer.removeAllViews()
        blocks.forEach { block ->
            val tv = TextView(context).apply {
                text = block.text
                setTextColor(Color.WHITE)
                textSize = 15f
                setPadding(dp(6), dp(2), dp(6), dp(2))
                background = GradientDrawable().apply {
                    cornerRadius = dp(4).toFloat()
                    setColor(Color.parseColor("#F2000000"))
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

    private fun bindBall() {
        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var moved = false

        ball.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = ballParams.x
                    startY = ballParams.y
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 12 || abs(dy) > 12) {
                        if (!moved) hidePanel()
                        moved = true
                    }
                    ballParams.x = startX + dx
                    ballParams.y = startY + dy
                    try { wm.updateViewLayout(v, ballParams) } catch (_: Exception) {}
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (!moved) togglePanel()
                    true
                }
                else -> false
            }
        }
    }

    private fun panelChip(text: String): TextView = TextView(context).apply {
        this.text = text
        textSize = 13f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        setPadding(dp(12), dp(8), dp(12), dp(8))
        background = GradientDrawable().apply {
            cornerRadius = dp(10).toFloat()
            setColor(Color.parseColor("#337E8A99"))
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

    private fun dp(value: Int): Int = (value * metrics.density).toInt()
}
