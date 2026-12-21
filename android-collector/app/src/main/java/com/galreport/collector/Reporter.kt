package com.galreport.collector

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

data class SyncResult(
    val received: Int,
    val added: Int,
    val removed: Int,
    val updated: Int
)

/** 把整库快照 POST 到本站 /api/report/sync，携带该设备的上报令牌。 */
class Reporter(private val baseUrl: String, private val token: String) {
    fun sync(deviceName: String, games: List<GameEntry>): SyncResult {
        val url = baseUrl.trimEnd('/') + "/api/report/sync"
        val arr = JSONArray()
        for (g in games) {
            arr.put(
                JSONObject().apply {
                    put("key", g.key)
                    put("title", g.title)
                    put("engine", g.engine)
                    put("source", g.source)
                    put("installed", g.installed)
                    put("coverUrl", g.coverUrl)
                    put("playtimeMs", g.playtimeMs)
                    put("lastPlayedAt", g.lastPlayedAt)
                }
            )
        }
        val body = JSONObject().apply {
            put("full", true) // 整库快照：服务端据此判断「新下载 / 已卸载」
            put("deviceName", deviceName)
            put("games", arr)
        }.toString()

        val resp = Http.postJson(url, body, mapOf("x-report-token" to token))
        val obj = JSONObject(resp)
        if (!obj.optBoolean("ok", false)) {
            throw IOException(obj.optString("error", "上报被拒绝"))
        }
        return SyncResult(
            received = obj.optInt("received"),
            added = obj.optInt("added"),
            removed = obj.optInt("removed"),
            updated = obj.optInt("updated")
        )
    }
}

/** 网站上的一个页面（用于选择游戏库归属哪个页面）。 */
data class ReportPage(val id: String, val title: String, val access: String)

/** /api/report/pages 的读取结果：当前归属 + 可选页面列表。 */
data class ReportPages(
    val deviceId: String,
    val deviceName: String,
    val pageId: String,
    val pages: List<ReportPage>
)

/** 读取 / 设置「本设备游戏库归属哪个网站页面」，用 #R- 上报令牌鉴权。 */
class ReportPagesClient(private val baseUrl: String, private val token: String) {
    fun fetch(): ReportPages {
        val url = baseUrl.trimEnd('/') + "/api/report/pages"
        val obj = JSONObject(Http.get(url, mapOf("x-report-token" to token)))
        if (!obj.optBoolean("ok", false)) {
            throw IOException(obj.optString("error", "读取页面列表失败"))
        }
        val arr = obj.optJSONArray("pages") ?: JSONArray()
        val pages = ArrayList<ReportPage>()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            pages.add(
                ReportPage(
                    id = p.optString("id"),
                    title = p.optString("title"),
                    access = p.optString("access", "public")
                )
            )
        }
        return ReportPages(
            deviceId = obj.optString("deviceId"),
            deviceName = obj.optString("deviceName"),
            pageId = obj.optString("pageId").ifBlank { "main" },
            pages = pages
        )
    }

    /** 绑定到指定页面，返回服务端确认后的 pageId。 */
    fun bind(pageId: String): String {
        val url = baseUrl.trimEnd('/') + "/api/report/pages"
        val body = JSONObject().put("pageId", pageId).toString()
        val obj = JSONObject(Http.postJson(url, body, mapOf("x-report-token" to token)))
        if (!obj.optBoolean("ok", false)) {
            throw IOException(obj.optString("error", "绑定页面失败"))
        }
        return obj.optString("pageId").ifBlank { "main" }
    }
}
