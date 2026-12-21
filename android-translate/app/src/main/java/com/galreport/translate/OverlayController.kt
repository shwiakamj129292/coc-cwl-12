package com.galreport.translate

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import kotlin.math.abs

/**
 * 悬浮层：一个可拖动的悬浮按钮 + 屏幕底部字幕条。
 *
 * - 悬浮按钮：点一下 = 暂停 / 继续；长按 = 停止翻译；拖动 = 换位置。
 * - 字幕条：不可点击、不挡操作，只在底部显示当前译文。
 */
class OverlayController(
    private val context: Context,
    private val onTogglePause: () -> Unit,
    private val onStop: () -> Unit,
) {
    private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())

    private val button = TextView(context).apply {
        text = "⏸"
        textSize = 20f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#CC6D28D9"))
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
        visibility = View.GONE
    }

    private val buttonParams = WindowManager.LayoutParams(
        dp(52), dp(52),
        overlayType(),
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = dp(12)
        y = dp(160)
    }

    private val subtitleParams = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.BOTTOM
        y = dp(90)
    }

    fun show() {
        if (button.parent == null) {
            try { wm.addView(button, buttonParams) } catch (_: Exception) {}
        }
        if (subtitle.parent == null) {
            try { wm.addView(subtitle, subtitleParams) } catch (_: Exception) {}
        }
        bindButton()
    }

    fun remove() {
        try { wm.removeView(button) } catch (_: Exception) {}
        try { wm.removeView(subtitle) } catch (_: Exception) {}
        handler.removeCallbacksAndMessages(null)
    }

    fun setSubtitle(text: String) {
        handler.post {
            if (text.isBlank()) {
                subtitle.visibility = View.GONE
            } else {
                subtitle.text = text
                subtitle.visibility = View.VISIBLE
                try { wm.updateViewLayout(subtitle, subtitleParams) } catch (_: Exception) {}
            }
        }
    }

    fun setPaused(paused: Boolean) {
        handler.post { button.text = if (paused) "▶" else "⏸" }
    }

    private fun bindButton() {
        var downRawX = 0f
        var downRawY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        var longFired = false
        val longPress = Runnable {
            longFired = true
            onStop()
        }

        button.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    startX = buttonParams.x
                    startY = buttonParams.y
                    moved = false
                    longFired = false
                    handler.postDelayed(longPress, 600)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 12 || abs(dy) > 12) {
                        moved = true
                        handler.removeCallbacks(longPress)
                    }
                    buttonParams.x = startX + dx
                    buttonParams.y = startY + dy
                    try { wm.updateViewLayout(v, buttonParams) } catch (_: Exception) {}
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    handler.removeCallbacks(longPress)
                    if (!moved && !longFired) onTogglePause()
                    true
                }
                else -> false
            }
        }
    }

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
