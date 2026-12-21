package com.galreport.collector

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import java.io.File

/** 条目名（文件夹名 / 压缩包名 / App 名）命中任意排除关键词即不录入。 */
private fun isExcluded(name: String, exclude: List<String>): Boolean =
    exclude.any { it.isNotBlank() && name.contains(it, ignoreCase = true) }

/**
 * 三类采集，覆盖用户要求的全部来源：
 *  1) ArchiveScanner  —— 下载的游戏资源压缩包（记录压缩包文件名）
 *  2) EmulatorScanner —— 解压出来供模拟器读取的游戏目录 / 关键文件（记录游戏名 + 引擎）
 *  3) AppScanner      —— 独立 App 游戏（PackageManager）
 * 每个来源产出的 GameEntry.key 都是稳定标识，服务端据此跨次上报对齐同一个游戏。
 */
object ArchiveScanner {
    // 常见 galgame 资源压缩包 / 分卷后缀。
    private val SUFFIXES = listOf(
        ".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".xz", ".bz2", ".001", ".part1.rar"
    )
    private const val MIN_BYTES = 1024L * 1024L // 小于 1MB 的多半不是游戏资源，过滤掉
    private const val MAX_DEPTH = 3

    fun scan(dirs: List<File>, keywords: List<String>, exclude: List<String>): List<GameEntry> {
        val result = ArrayList<GameEntry>()
        val seen = HashSet<String>()
        for (dir in dirs) {
            if (!dir.isDirectory) continue
            val files = try {
                dir.walkTopDown().maxDepth(MAX_DEPTH).toList()
            } catch (_: Exception) {
                emptyList()
            }
            for (f in files) {
                if (!f.isFile) continue
                val lower = f.name.lowercase()
                if (SUFFIXES.none { lower.endsWith(it) }) continue
                if (f.length() < MIN_BYTES) continue
                if (keywords.isNotEmpty() && keywords.none { lower.contains(it.lowercase()) }) continue
                val title = stripExt(f.name)
                if (isExcluded(title, exclude)) continue
                // 压缩包以文件名作为稳定 key：重新下载同名文件仍视为同一个。
                val key = "archive:" + lower
                if (!seen.add(key)) continue
                result.add(
                    GameEntry(
                        key = key,
                        title = title,
                        engine = "",
                        source = "archive"
                    )
                )
            }
        }
        return result
    }

    private fun stripExt(name: String): String {
        val lower = name.lowercase()
        for (s in listOf(".tar.gz", ".tar.bz2", ".tar.xz")) {
            if (lower.endsWith(s)) return name.dropLast(s.length)
        }
        val i = name.lastIndexOf('.')
        return if (i > 0) name.substring(0, i) else name
    }
}

/**
 * 递归扫描配置的游戏根目录：从每个根目录向下最多 [EmulatorScanner] 层（scanDepth），
 * 凡是「直接」包含游戏特征文件的文件夹就算一个游戏（不再只认一级子目录）。
 * 命中一个游戏后不再深入其内部；名字命中排除关键词的文件夹整棵跳过。
 * 并行保留旧行为：detectEngine 只看该目录的直接文件，避免把「父目录」误判成游戏。
 */
object EmulatorScanner {
    fun scan(roots: List<File>, depth: Int, exclude: List<String>): List<GameEntry> {
        val result = ArrayList<GameEntry>()
        val seen = HashSet<String>()
        for (root in roots) {
            if (!root.isDirectory) continue
            walk(root, depth.coerceIn(0, 12), exclude, seen, result)
        }
        return result
    }

    private fun walk(
        dir: File,
        depthLeft: Int,
        exclude: List<String>,
        seen: MutableSet<String>,
        out: MutableList<GameEntry>
    ) {
        if (isExcluded(dir.name, exclude)) return
        val engine = detectEngine(dir)
        if (engine != null) {
            val key = "emulator:" + dir.absolutePath
            if (seen.add(key)) {
                out.add(GameEntry(key = key, title = dir.name, engine = engine, source = "emulator"))
            }
            return // 已认定为游戏根，内部不再翻
        }
        if (depthLeft <= 0) return
        val children = try {
            dir.listFiles()
        } catch (_: Exception) {
            null
        } ?: return
        for (child in children) {
            if (child.isDirectory) walk(child, depthLeft - 1, exclude, seen, out)
        }
    }

    /** 只看该目录「直接」包含的文件后缀判断引擎；都不匹配则返回 null（不当作游戏）。 */
    private fun detectEngine(dir: File): String? {
        val files = try {
            dir.listFiles()
        } catch (_: Exception) {
            null
        } ?: return null
        var hasXp3 = false
        var hasKs = false
        var hasNsa = false
        var hasRpa = false
        var hasRpy = false
        var hasPck = false
        var hasYpf = false
        var hasExe = false
        for (f in files) {
            if (!f.isFile) continue
            val n = f.name.lowercase()
            when {
                n.endsWith(".xp3") -> hasXp3 = true
                n.endsWith(".ks") -> hasKs = true
                n.endsWith(".nsa") || n.endsWith(".nsc") -> hasNsa = true
                n.endsWith(".rpa") -> hasRpa = true
                n.endsWith(".rpy") || n.endsWith(".rpyc") -> hasRpy = true
                n.endsWith(".pck") -> hasPck = true
                n.endsWith(".ypf") -> hasYpf = true
                n.endsWith(".exe") -> hasExe = true
            }
        }
        return when {
            hasXp3 -> "kirikiri"
            hasRpa || hasRpy -> "renpy"
            hasNsa || hasKs -> "nscripter"
            hasYpf -> "yuris"
            hasPck -> "godot"
            hasExe -> "pc"
            else -> null
        }
    }
}

object AppScanner {
    // 已知的 galgame / 视觉小说 / PC 模拟器包名前缀（Android 上常见的「独立 App 游戏」）。
    private val KNOWN_PREFIXES = listOf(
        "com.tyranor", "org.tvp", "com.mandarine", "com.axnsan", "com.eltechs",
        "com.hikari", "com.mtool", "ru.iiec", "com.aeris", "com.winlator"
    )

    /**
     * @param selected 用户在「选择要记录的 App」里勾选的包名集合。
     *   非空 → 只录入勾选的 App（无视默认识别规则）；为空 → 按默认规则（已知模拟器 / 游戏分类 / 关键词）自动识别。
     */
    fun scan(
        context: Context,
        keywords: List<String>,
        onlyGames: Boolean,
        selected: Set<String>,
        exclude: List<String>
    ): List<GameEntry> {
        val pm = context.packageManager
        val result = ArrayList<GameEntry>()
        val apps = try {
            pm.getInstalledApplications(PackageManager.GET_META_DATA)
        } catch (_: Exception) {
            emptyList()
        }
        val self = context.packageName
        val manual = selected.isNotEmpty()
        for (ai in apps) {
            if (ai.packageName == self) continue
            val label = try {
                pm.getApplicationLabel(ai).toString()
            } catch (_: Exception) {
                ai.packageName
            }
            if (manual) {
                // 只录入用户勾选的包名，其余一律不报；勾选的优先，不受排除关键词影响。
                if (!selected.contains(ai.packageName)) continue
            } else {
                if (isExcluded(label, exclude)) continue
                val isSystem = (ai.flags and
                    (ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0
                val knownRuntime = KNOWN_PREFIXES.any { ai.packageName.startsWith(it) }
                val keywordHit = keywords.any { it.isNotBlank() && label.contains(it, ignoreCase = true) }
                val declaredGame = ai.category == ApplicationInfo.CATEGORY_GAME
                val looksGame = knownRuntime || keywordHit || declaredGame
                if (onlyGames && !looksGame) continue
                if (isSystem && !looksGame) continue
            }
            result.add(
                GameEntry(
                    key = "app:" + ai.packageName,
                    title = label,
                    engine = "android-app",
                    source = "app"
                )
            )
        }
        return result
    }
}
