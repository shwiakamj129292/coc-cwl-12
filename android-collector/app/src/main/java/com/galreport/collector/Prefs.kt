package com.galreport.collector

import android.content.Context
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/** 本地设置与缓存（服务器地址、上报令牌、扫描目录、上次结果、封面缓存等）。 */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("gal_collector", Context.MODE_PRIVATE)

    var baseUrl: String
        get() = sp.getString(K_BASE_URL, "") ?: ""
        set(v) { sp.edit().putString(K_BASE_URL, v.trim()).apply() }

    var token: String
        get() = sp.getString(K_TOKEN, "") ?: ""
        set(v) { sp.edit().putString(K_TOKEN, v.trim()).apply() }

    var deviceName: String
        get() = sp.getString(K_DEVICE_NAME, "") ?: ""
        set(v) { sp.edit().putString(K_DEVICE_NAME, v.trim()).apply() }

    var scanEmulator: Boolean
        get() = sp.getBoolean(K_SCAN_EMULATOR, true)
        set(v) { sp.edit().putBoolean(K_SCAN_EMULATOR, v).apply() }

    var scanArchives: Boolean
        get() = sp.getBoolean(K_SCAN_ARCHIVES, true)
        set(v) { sp.edit().putBoolean(K_SCAN_ARCHIVES, v).apply() }

    var scanApps: Boolean
        get() = sp.getBoolean(K_SCAN_APPS, true)
        set(v) { sp.edit().putBoolean(K_SCAN_APPS, v).apply() }

    var onlyGameApps: Boolean
        get() = sp.getBoolean(K_ONLY_GAME_APPS, true)
        set(v) { sp.edit().putBoolean(K_ONLY_GAME_APPS, v).apply() }

    /** 采集「未安装的安卓包」：在下载目录里找出 .apk 文件录入（installed=false）。 */
    var scanApkFiles: Boolean
        get() = sp.getBoolean(K_SCAN_APK, true)
        set(v) { sp.edit().putBoolean(K_SCAN_APK, v).apply() }

    var lookupCover: Boolean
        get() = sp.getBoolean(K_LOOKUP_COVER, true)
        set(v) { sp.edit().putBoolean(K_LOOKUP_COVER, v).apply() }

    /** 每天自动扫描的时刻（小时 / 分钟），默认 03:00。 */
    var dailyHour: Int
        get() = sp.getInt(K_DAILY_HOUR, 3)
        set(v) { sp.edit().putInt(K_DAILY_HOUR, v).apply() }

    var dailyMinute: Int
        get() = sp.getInt(K_DAILY_MINUTE, 0)
        set(v) { sp.edit().putInt(K_DAILY_MINUTE, v).apply() }

    var gameDirs: List<String>
        get() = splitLines(sp.getString(K_GAME_DIRS, "") ?: "")
        set(v) { sp.edit().putString(K_GAME_DIRS, v.joinToString("\n")).apply() }

    var downloadDirs: List<String>
        get() = splitLines(sp.getString(K_DOWNLOAD_DIRS, "") ?: "")
        set(v) { sp.edit().putString(K_DOWNLOAD_DIRS, v.joinToString("\n")).apply() }

    var keywords: List<String>
        get() = splitComma(sp.getString(K_KEYWORDS, "") ?: "")
        set(v) { sp.edit().putString(K_KEYWORDS, v.joinToString(",")).apply() }

    /** 排除关键词：条目名（文件夹名 / 压缩包名 / App 名）命中任意一个就不录入。 */
    var excludeKeywords: List<String>
        get() = splitComma(sp.getString(K_EXCLUDE, "") ?: "")
        set(v) { sp.edit().putString(K_EXCLUDE, v.joinToString(",")).apply() }

    /** 每个游戏根目录向下扫描的层数（越大翻得越深、越耗电），默认 4。 */
    var scanDepth: Int
        get() = sp.getInt(K_SCAN_DEPTH, 4)
        set(v) { sp.edit().putInt(K_SCAN_DEPTH, v).apply() }

    /** 用户手动勾选、要录入的 App 包名集合；为空表示按默认规则自动识别。 */
    var selectedAppPackages: Set<String>
        get() = sp.getStringSet(K_SELECTED_APPS, emptySet()) ?: emptySet()
        set(v) { sp.edit().putStringSet(K_SELECTED_APPS, v).apply() }

    /**
     * 「分类 / 引擎层」文件夹名：像 tyranor 那样，游戏根目录里还夹着一层按引擎区分的文件夹，
     * 名字命中这里的文件夹会「再进一层」（它下面的子文件夹才是游戏）。
     * 未设置过时返回内置常见引擎名默认值，可自行增删。
     */
    var containerNames: List<String>
        get() = if (sp.contains(K_CONTAINERS)) {
            splitComma(sp.getString(K_CONTAINERS, "") ?: "")
        } else {
            DEFAULT_CONTAINERS
        }
        set(v) { sp.edit().putString(K_CONTAINERS, v.joinToString(",")).apply() }

    var lastStatus: String
        get() = sp.getString(K_LAST_STATUS, "") ?: ""
        set(v) { sp.edit().putString(K_LAST_STATUS, v).apply() }

    /** 是否已看过应用内「使用教程 / 快速上手」：首次启动自动弹一次，之后可随时手动打开。 */
    var guideSeen: Boolean
        get() = sp.getBoolean(K_GUIDE_SEEN, false)
        set(v) { sp.edit().putBoolean(K_GUIDE_SEEN, v).apply() }

    /** 本设备游戏库在网站上归属的页面 id（默认主页面 main），由 App 内选择或网站后台指派。 */
    var reportPageId: String
        get() = sp.getString(K_REPORT_PAGE, "main") ?: "main"
        set(v) { sp.edit().putString(K_REPORT_PAGE, v.trim()).apply() }

    /** 上面那个页面的展示名，仅用于界面提示（可能被网站后台改动，每次选择时刷新）。 */
    var reportPageTitle: String
        get() = sp.getString(K_REPORT_PAGE_TITLE, "") ?: ""
        set(v) { sp.edit().putString(K_REPORT_PAGE_TITLE, v.trim()).apply() }

    var lastSyncAt: Long
        get() = sp.getLong(K_LAST_SYNC, 0L)
        set(v) { sp.edit().putLong(K_LAST_SYNC, v).apply() }

    /** 上一次成功完成「完整扫描」的时间：日常走快速对照，约每 7 天做一次完整扫描。 */
    var lastFullScanAt: Long
        get() = sp.getLong(K_LAST_FULL, 0L)
        set(v) { sp.edit().putLong(K_LAST_FULL, v).apply() }

    /** 是否有「已扫到但还没全部上传成功」的数据：为 true 时会自动补传，直到全部传完才停。 */
    var pendingUpload: Boolean
        get() = sp.getBoolean(K_PENDING, false)
        set(v) { sp.edit().putBoolean(K_PENDING, v).apply() }

    /** 设备名：优先用户填写，否则用机型（多台设备自动区分）。 */
    fun effectiveDeviceName(): String {
        val n = deviceName
        if (n.isNotBlank()) return n
        val model = Build.MODEL
        return if (model.isNullOrBlank()) "Android 设备" else model
    }

    /**
     * 把全部设置导出成一段可复制的「备份码」（单行 JSON）。
     * 换新包 / 换手机后粘贴它即可恢复全部设置；其中最关键的是 [token]——
     * 填回同一个 `#R-` 令牌，网站上已有的游戏库与人工标注（状态 / 评分 / 备注 / 封面 / 标签）
     * 就会全部继承回来，不会因为重装而丢失。
     */
    fun exportBackupJson(): String {
        val obj = JSONObject()
        obj.put("app", BACKUP_APP)
        obj.put("v", 1)
        obj.put(K_BASE_URL, baseUrl)
        obj.put(K_TOKEN, token)
        obj.put(K_DEVICE_NAME, deviceName)
        obj.put(K_SCAN_EMULATOR, scanEmulator)
        obj.put(K_SCAN_ARCHIVES, scanArchives)
        obj.put(K_SCAN_APPS, scanApps)
        obj.put(K_SCAN_APK, scanApkFiles)
        obj.put(K_ONLY_GAME_APPS, onlyGameApps)
        obj.put(K_LOOKUP_COVER, lookupCover)
        obj.put(K_DAILY_HOUR, dailyHour)
        obj.put(K_DAILY_MINUTE, dailyMinute)
        obj.put(K_SCAN_DEPTH, scanDepth)
        obj.put(K_GAME_DIRS, JSONArray(gameDirs))
        obj.put(K_DOWNLOAD_DIRS, JSONArray(downloadDirs))
        obj.put(K_KEYWORDS, JSONArray(keywords))
        obj.put(K_EXCLUDE, JSONArray(excludeKeywords))
        obj.put(K_CONTAINERS, JSONArray(containerNames))
        obj.put(K_SELECTED_APPS, JSONArray(selectedAppPackages.toList()))
        obj.put(K_REPORT_PAGE, reportPageId)
        obj.put(K_REPORT_PAGE_TITLE, reportPageTitle)
        return obj.toString()
    }

    /** 解析备份码并写回全部设置；不是本 App 的备份码或格式损坏时返回 false。 */
    fun importBackupJson(raw: String): Boolean {
        val text = raw.trim()
        if (text.isEmpty()) return false
        val obj = try {
            JSONObject(text)
        } catch (_: Exception) {
            return false
        }
        if (obj.optString("app") != BACKUP_APP) return false
        if (obj.has(K_BASE_URL)) baseUrl = obj.optString(K_BASE_URL)
        if (obj.has(K_TOKEN)) token = obj.optString(K_TOKEN)
        if (obj.has(K_DEVICE_NAME)) deviceName = obj.optString(K_DEVICE_NAME)
        if (obj.has(K_SCAN_EMULATOR)) scanEmulator = obj.optBoolean(K_SCAN_EMULATOR, scanEmulator)
        if (obj.has(K_SCAN_ARCHIVES)) scanArchives = obj.optBoolean(K_SCAN_ARCHIVES, scanArchives)
        if (obj.has(K_SCAN_APPS)) scanApps = obj.optBoolean(K_SCAN_APPS, scanApps)
        if (obj.has(K_SCAN_APK)) scanApkFiles = obj.optBoolean(K_SCAN_APK, scanApkFiles)
        if (obj.has(K_ONLY_GAME_APPS)) onlyGameApps = obj.optBoolean(K_ONLY_GAME_APPS, onlyGameApps)
        if (obj.has(K_LOOKUP_COVER)) lookupCover = obj.optBoolean(K_LOOKUP_COVER, lookupCover)
        if (obj.has(K_DAILY_HOUR)) dailyHour = obj.optInt(K_DAILY_HOUR, dailyHour)
        if (obj.has(K_DAILY_MINUTE)) dailyMinute = obj.optInt(K_DAILY_MINUTE, dailyMinute)
        if (obj.has(K_SCAN_DEPTH)) scanDepth = obj.optInt(K_SCAN_DEPTH, scanDepth)
        if (obj.has(K_GAME_DIRS)) gameDirs = readStringList(obj, K_GAME_DIRS)
        if (obj.has(K_DOWNLOAD_DIRS)) downloadDirs = readStringList(obj, K_DOWNLOAD_DIRS)
        if (obj.has(K_KEYWORDS)) keywords = readStringList(obj, K_KEYWORDS)
        if (obj.has(K_EXCLUDE)) excludeKeywords = readStringList(obj, K_EXCLUDE)
        if (obj.has(K_CONTAINERS)) containerNames = readStringList(obj, K_CONTAINERS)
        if (obj.has(K_SELECTED_APPS)) selectedAppPackages = readStringList(obj, K_SELECTED_APPS).toSet()
        if (obj.has(K_REPORT_PAGE)) reportPageId = obj.optString(K_REPORT_PAGE)
        if (obj.has(K_REPORT_PAGE_TITLE)) reportPageTitle = obj.optString(K_REPORT_PAGE_TITLE)
        return true
    }

    private fun readStringList(obj: JSONObject, key: String): List<String> {
        val arr = obj.optJSONArray(key) ?: return emptyList()
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val v = arr.optString(i).trim()
            if (v.isNotEmpty()) out.add(v)
        }
        return out
    }

    // 封面缓存：游戏名 -> 封面 URL，避免每次扫描都重复联网查询。
    private val coverCacheMap: MutableMap<String, String> by lazy {
        val map = HashMap<String, String>()
        val raw = sp.getString(K_COVER_CACHE, "") ?: ""
        if (raw.isNotEmpty()) {
            try {
                val obj = JSONObject(raw)
                for (k in obj.keys()) map[k] = obj.optString(k)
            } catch (_: Exception) {
                // 缓存损坏时忽略，重新累积即可。
            }
        }
        map
    }

    fun coverCached(title: String): String? = coverCacheMap[title]

    fun cacheCover(title: String, url: String) {
        coverCacheMap[title] = url
        val obj = JSONObject()
        for ((k, v) in coverCacheMap) obj.put(k, v)
        sp.edit().putString(K_COVER_CACHE, obj.toString()).apply()
    }

    companion object {
        /** 备份码里的应用标识，用来确认「这是本 App 导出的配置」。 */
        private const val BACKUP_APP = "gal-collector"
        private const val K_BASE_URL = "baseUrl"
        private const val K_TOKEN = "token"
        private const val K_DEVICE_NAME = "deviceName"
        private const val K_SCAN_EMULATOR = "scanEmulator"
        private const val K_SCAN_ARCHIVES = "scanArchives"
        private const val K_SCAN_APPS = "scanApps"
        private const val K_SCAN_APK = "scanApkFiles"
        private const val K_ONLY_GAME_APPS = "onlyGameApps"
        private const val K_LOOKUP_COVER = "lookupCover"
        private const val K_DAILY_HOUR = "dailyHour"
        private const val K_DAILY_MINUTE = "dailyMinute"
        private const val K_GAME_DIRS = "gameDirs"
        private const val K_DOWNLOAD_DIRS = "downloadDirs"
        private const val K_KEYWORDS = "keywords"
        private const val K_EXCLUDE = "excludeKeywords"
        private const val K_SCAN_DEPTH = "scanDepth"
        private const val K_CONTAINERS = "containerNames"
        private const val K_SELECTED_APPS = "selectedAppPackages"
        private const val K_LAST_STATUS = "lastStatus"
        private const val K_GUIDE_SEEN = "guideSeen"
        private const val K_LAST_SYNC = "lastSyncAt"
        private const val K_LAST_FULL = "lastFullScanAt"
        private const val K_PENDING = "pendingUpload"
        private const val K_COVER_CACHE = "coverCache"
        private const val K_REPORT_PAGE = "reportPageId"
        private const val K_REPORT_PAGE_TITLE = "reportPageTitle"

        /** 常见模拟器 / 引擎 / 分类文件夹名（大小写不敏感）：这些文件夹要「再进一层」才是游戏。 */
        val DEFAULT_CONTAINERS = listOf(
            "kirikiri", "kirikiri2", "krkr", "krkr2", "kiri", "krkrz",
            "ons", "onsyuri", "onscripter", "ponscripter", "nscripter", "nscripter2",
            "pymo", "renpy", "yuris", "artemis", "reallive", "siglus",
            "buriko", "majiro", "system40", "catness", "rlvm", "softpal"
        )

        private fun splitLines(raw: String): List<String> =
            raw.split("\n").map { it.trim() }.filter { it.isNotEmpty() }

        private fun splitComma(raw: String): List<String> =
            raw.split(",", "，").map { it.trim() }.filter { it.isNotEmpty() }
    }
}
