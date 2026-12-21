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
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.max

/** 译文显示方式（可在悬浮层里点按钮切换）。 */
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
 * 悬浮层：可拖动的悬浮按钮（暂停 / 停止）+ 显示方式按钮 + 字幕条 / 覆盖层。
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
    private val screenHeight = context.resources.displayMetrics.heightPixels

    /** 当前显示方式。会在触摸线程（主线程）与抓屏协程线程之间读写，故加 @Volatile。 */
    @Volatile
    var mode: DisplayMode = DisplayMode.ABOVE
        private set

    /** 覆盖层最近一次渲染的内容签名，内容没变就不重绘，减少闪烁。 */
    private var lastCoverSignature: String? = null

    private val pauseButton = TextView(context).apply {
        text = "⏸"
        textSize = 20f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#CC6D28D9"))
        }
    }

    private val modeButton = TextView(context).apply {
        text = mode.label
        textSize = 12f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        setPadding(dp(10), dp(6), dp(10), dp(6))
        background = GradientDrawable().apply {
            cornerRadius = dp(14).toFloat()
            setColor(Color.parseColor("#CC0E7490"))
        }
    }

    private val subtitle = TextView(context).apply {
        setTextColor(Color.WHITE)
        textSize = 17f
        setPadding(dp(16), dp(12), dp(16), dp(12))
        background = GradientDrawable().apply {
            cornerRadius = dp(12).toFloat()
            setColor(Color.parseColor("#E6000000"))
        }
        // 兜底：即便出现异常文本，字幕条也最多占 4 行，不会铺满整屏。
        maxLines = 4
        ellipsize = TextUtils.TruncateAt.END
        visibility = View.GONE
    }

    /** 覆盖模式用：铺满全屏的容器，里面按原文位置摆放译文。 */
    private val coverContainer = FrameLayout(context).apply { visibility = View.GONE }

    private val pauseParams = WindowManager.LayoutParams(
        dp(52), dp(52),
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(160)
    }

    private val modeParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(224)
    }

    private val subtitleParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        secureFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS),
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.BOTTOM
        y = dp(90)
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
        addIfAbsent(pauseButton, pauseParams)
        addIfAbsent(modeButton, modeParams)
        addIfAbsent(subtitle, subtitleParams)
        addIfAbsent(coverContainer, coverParams)
        bindDrag(pauseButton, pauseParams, onTap = onTogglePause, onLongPress = onStop)
        bindDrag(modeButton, modeParams, onTap = { cycleMode() })
    }

    fun remove() {
        try { wm.removeView(pauseButton) } catch (_: Exception) {}
        try { wm.removeView(modeButton) } catch (_: Exception) {}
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
        handler.post { pauseButton.text = if (paused) "▶" else "⏸" }
    }

    private fun cycleMode() {
        mode = when (mode) {
            DisplayMode.ABOVE -> DisplayMode.BELOW
            DisplayMode.BELOW -> DisplayMode.COVER
            DisplayMode.COVER -> DisplayMode.ABOVE
        }
        modeButton.text = mode.label
        if (mode != DisplayMode.COVER) hideCover()
        onModeChanged(mode)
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

        if (below) {
            // gravity=TOP：y 从屏幕顶部起算，把字幕条放到原文下方。
            subtitleParams.gravity = Gravity.TOP or Gravity.START
            subtitleParams.x = 0
            subtitleParams.y = if (anchor != null && anchor > 0) {
                val maxY = (screenHeight - dp(120)).coerceAtLeast(dp(8))
                (anchor + dp(12)).coerceIn(dp(8), maxY)
            } else {
                dp(90)
            }
        } else {
            // gravity=BOTTOM：y 从屏幕底部起算，把字幕条放到原文上方。
            subtitleParams.gravity = Gravity.BOTTOM
            subtitleParams.x = 0
            subtitleParams.y = if (anchor != null && anchor > 0) {
                val maxY = (screenHeight - dp(140)).coerceAtLeast(dp(8))
                (screenHeight - anchor + dp(12)).coerceIn(dp(8), maxY)
            } else {
                dp(90)
            }
        }
        try { wm.updateViewLayout(subtitle, subtitleParams) } catch (_: Exception) {}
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

    private fun bindDrag(
        view: View,
        params: WindowManager.LayoutParams,
        onTap: () -> Unit,
        onLongPress: (() -> Unit)? = null,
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
