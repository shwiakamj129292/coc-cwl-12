package com.galreport.collector

import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * 按游戏名去 VNDB / Bangumi 查封面 URL（服务器只存 URL 字符串，不接收图片文件）。
 * 结果按游戏名缓存在本地，避免重复联网。一次扫描最多查 [MAX_LOOKUPS] 个，控制耗时与限流。
 */
class CoverResolver(private val prefs: Prefs) {
    private var lookups = 0

    fun resolve(title: String): String {
        val name = title.trim()
        if (name.isEmpty()) return ""
        prefs.coverCached(name)?.let { return it }
        if (lookups >= MAX_LOOKUPS) return ""
        lookups += 1
        val url = queryVndb(name).ifEmpty { queryBangumi(name) }
        prefs.cacheCover(name, url)
        return url
    }

    private fun queryVndb(title: String): String {
        return try {
            val body = JSONObject().apply {
                put("filters", JSONArray().put("search").put("=").put(title))
                put("fields", "id,title,image.url")
                put("results", 1)
            }.toString()
            val resp = Http.postJson(
                "https://api.vndb.org/kana/vn",
                body,
                mapOf("User-Agent" to USER_AGENT)
            )
            val results = JSONObject(resp).optJSONArray("results")
            results?.optJSONObject(0)?.optJSONObject("image")?.optString("url") ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun queryBangumi(title: String): String {
        return try {
            val keyword = URLEncoder.encode(title, "UTF-8")
            val resp = Http.get(
                "https://api.bgm.tv/search/subject/$keyword?type=2&responseGroup=large&max_results=1",
                mapOf("User-Agent" to USER_AGENT, "Accept" to "application/json")
            )
            val first = JSONObject(resp).optJSONArray("list")?.optJSONObject(0)
            if (first == null) {
                ""
            } else {
                val img = first.optJSONObject("images")?.optString("large").orEmpty()
                if (img.isNotEmpty()) img else first.optString("image")
            }
        } catch (_: Exception) {
            ""
        }
    }

    companion object {
        private const val MAX_LOOKUPS = 40
        private const val USER_AGENT = "GalCollector/1.0 (personal game-library collector)"
    }
}
