package com.galreport.collector

import android.content.Context
import org.json.JSONObject
import java.io.File
import kotlin.math.abs

/**
 * 上一次扫描到每个条目的「轻量指纹」与已解析好的结果：名字 + 大小(size) + 修改时间(mtime) + 引擎 + 封面。
 *
 * 用途：日常自动扫描做「快速对照」——只要条目的名字与大小（差不多）没变，就认为它「还在」，
 * 直接复用缓存结果，跳过深挖目录 / 解析安装包 / 联网查封面，把「每天一次的全量重扫」变成秒级对照。
 * 只有「新的」或「改动过的」条目才会真正深扫一次；完整全量扫描由约每周一次自动或手动触发。
 */
class ScanCache(context: Context) {
    class Rec(
        val size: Long,
        val mtime: Long,
        val title: String,
        val engine: String,
        val source: String,
        val installed: Boolean,
        val coverUrl: String,
        val entryKey: String
    )

    private val file = File(context.filesDir, "scan_cache.json")
    private val map = HashMap<String, Rec>()
    private var pendingWrites = 0

    init {
        load()
    }

    operator fun get(key: String): Rec? = map[key]

    fun put(key: String, rec: Rec) {
        map[key] = rec
        // 大库首次扫描很慢：分批落盘，万一中途被打断也不会丢失已扫到的进度。
        if (++pendingWrites >= FLUSH_EVERY) flush()
    }

    fun flush() {
        pendingWrites = 0
        try {
            val items = JSONObject()
            for ((k, r) in map) {
                items.put(
                    k,
                    JSONObject().apply {
                        put("sz", r.size)
                        put("mt", r.mtime)
                        put("ti", r.title)
                        put("en", r.engine)
                        put("sr", r.source)
                        put("in", r.installed)
                        put("cv", r.coverUrl)
                        put("ek", r.entryKey)
                    }
                )
            }
            file.writeText(JSONObject().apply { put("v", 1); put("items", items) }.toString())
        } catch (_: Exception) {
            // 缓存只是加速手段，写失败不影响上报。
        }
    }

    private fun load() {
        try {
            if (!file.exists()) return
            val items = JSONObject(file.readText()).optJSONObject("items") ?: return
            for (k in items.keys()) {
                val o = items.optJSONObject(k) ?: continue
                map[k] = Rec(
                    size = o.optLong("sz"),
                    mtime = o.optLong("mt"),
                    title = o.optString("ti"),
                    engine = o.optString("en"),
                    source = o.optString("sr"),
                    installed = o.optBoolean("in", true),
                    coverUrl = o.optString("cv"),
                    entryKey = o.optString("ek").ifBlank { k }
                )
            }
        } catch (_: Exception) {
            // 缓存损坏时忽略，重新累积即可。
        }
    }

    companion object {
        private const val FLUSH_EVERY = 300

        /** 「大小差不多」：完全相同，或相差在 2%（且至少 64KB）以内，都当作「还在 / 没变」。 */
        fun sizeClose(a: Long, b: Long): Boolean {
            if (a == b) return true
            if (a <= 0 || b <= 0) return false
            return abs(a - b) <= maxOf(64L * 1024L, a / 50)
        }
    }
}
