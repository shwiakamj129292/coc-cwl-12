package com.galreport.collector

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** 上报给服务器的「一个游戏」条目，字段与 /api/report/sync 的 games[] 一一对应。 */
data class GameEntry(
    val key: String,
    val title: String,
    val engine: String = "",
    val source: String,
    val installed: Boolean = true,
    val coverUrl: String = "",
    val playtimeMs: Long = 0L,
    val lastPlayedAt: Long = 0L
)

fun fmtTime(ms: Long): String =
    if (ms <= 0L) "—"
    else SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault()).format(Date(ms))
