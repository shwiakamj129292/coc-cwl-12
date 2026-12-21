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
