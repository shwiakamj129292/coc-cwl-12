package com.galreport.collector

import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import androidx.appcompat.app.AppCompatActivity

/**
 * 应用内「使用教程 / 快速上手」：默认只显示极简 6 步，照着做即可上手；
 * 看不懂时点「点开详细教程」展开全部功能说明（令牌怎么拿、每项设置、存储卡、排查等）。
 */
class GuideActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_guide)

        val detail = findViewById<LinearLayout>(R.id.llGuideDetail)
        val btnDetail = findViewById<Button>(R.id.btnGuideDetail)
        btnDetail.setOnClickListener {
            val show = detail.visibility != View.VISIBLE
            detail.visibility = if (show) View.VISIBLE else View.GONE
            btnDetail.text = getString(if (show) R.string.guide_detail_hide else R.string.guide_detail_open)
        }
        findViewById<Button>(R.id.btnGuideBack).setOnClickListener { finish() }
    }
}
