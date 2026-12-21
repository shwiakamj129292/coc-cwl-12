package com.galreport.collector

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** 一次运行的记录：时间、成败、原因分类、摘要。用于「任务记录 / 诊断」页。 */
data class RunRecord(
    val at: Long,
    val ok: Boolean,
    val reason: String,
    val summary: String
)

/** 把每次「扫描 + 上报」的结果追加保存到本地，最多保留最近 [MAX] 条。 */
object RunLog {
    private const val MAX = 60
    private const val KEY = "records"

    fun add(context: Context, rec: RunRecord) {
        try {
            val list = load(context).toMutableList()
            list.add(0, rec) // 最新在前
            if (list.size > MAX) list.subList(MAX, list.size).clear()
            sp(context).edit().putString(KEY, toJson(list)).apply()
        } catch (_: Exception) {
            // 记录失败不影响上报。
        }
    }

    fun load(context: Context): List<RunRecord> {
        val raw = sp(context).getString(KEY, "") ?: ""
        if (raw.isEmpty()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val list = ArrayList<RunRecord>(arr.length())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                list.add(
                    RunRecord(
                        at = o.optLong("at"),
                        ok = o.optBoolean("ok"),
                        reason = o.optString("reason"),
                        summary = o.optString("summary")
                    )
                )
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun clear(context: Context) {
        sp(context).edit().remove(KEY).apply()
    }

    private fun toJson(list: List<RunRecord>): String {
        val arr = JSONArray()
        for (r in list) {
            arr.put(
                JSONObject().apply {
                    put("at", r.at)
                    put("ok", r.ok)
                    put("reason", r.reason)
                    put("summary", r.summary)
                }
            )
        }
        return arr.toString()
    }

    private fun sp(context: Context) =
        context.getSharedPreferences("gal_run_log", Context.MODE_PRIVATE)
}
