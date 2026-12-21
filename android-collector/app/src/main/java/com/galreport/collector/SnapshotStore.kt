package com.galreport.collector

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** 本地保存上一次扫描到的游戏 key 集合：这次没了 = 已卸载，新出现 = 新下载。 */
object SnapshotStore {
    private fun file(context: Context) = File(context.filesDir, "last_snapshot.json")

    fun load(context: Context): Set<String> {
        val f = file(context)
        if (!f.exists()) return emptySet()
        return try {
            val arr = JSONObject(f.readText()).optJSONArray("keys") ?: JSONArray()
            val set = HashSet<String>()
            for (i in 0 until arr.length()) set.add(arr.optString(i))
            set
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun save(context: Context, keys: Collection<String>, at: Long) {
        try {
            val arr = JSONArray()
            for (k in keys) arr.put(k)
            val obj = JSONObject().apply {
                put("at", at)
                put("keys", arr)
            }
            file(context).writeText(obj.toString())
        } catch (_: Exception) {
            // 本地快照只是辅助，写失败不影响上报。
        }
    }
}
