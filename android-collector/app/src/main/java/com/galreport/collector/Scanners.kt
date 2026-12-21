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

    fun scan(
        dirs: List<File>,
        keywords: List<String>,
        exclude: List<String>,
        cache: ScanCache,
        full: Boolean
    ): List<GameEntry> {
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
                val size = f.length()
                if (size < MIN_BYTES) continue
                if (keywords.isNotEmpty() && keywords.none { lower.contains(it.lowercase()) }) continue
                val title = stripExt(f.name)
                if (isExcluded(title, exclude)) continue
                // 压缩包以文件名作为稳定 key：重新下载同名文件仍视为同一个。
                val key = "archive:" + lower
                if (!seen.add(key)) continue
                val mtime = f.lastModified()
                val cached = cache[key]
                // 快速对照：名字 + 大小（差不多）没变就当作「资源还在」，直接复用（含封面）。
                if (!full && cached != null && cached.title == title &&
                    (cached.mtime == mtime || ScanCache.sizeClose(size, cached.size))
                ) {
                    result.add(GameEntry(key, title, cached.engine, "archive", true, cached.coverUrl))
                    continue
                }
                cache.put(key, ScanCache.Rec(size, mtime, title, "", "archive", true, "", key))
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
 * 解压目录扫描 —— 按用户实际目录结构设计：
 *   勾选一个「游戏目录」后，它的**直接子文件夹就是一个游戏**（子文件夹名 = 游戏名）；
 *   再往里是游戏自带的内部文件夹，不再当作新游戏。
 * 判定条件：该子文件夹内（含 [depth] 层子目录）**只要含有文件**就算一个游戏（引擎类型尽力识别，识别不出则为空）；
 * 空的子文件夹跳过。名字命中排除关键词的跳过；已被单独勾选为「容器」的子文件夹跳过（避免同一游戏重复录入）。
 */
object EmulatorScanner {
    fun scan(
        roots: List<File>,
        depth: Int,
        exclude: List<String>,
        containers: List<String>,
        cache: ScanCache,
        full: Boolean
    ): List<GameEntry> {
        val result = ArrayList<GameEntry>()
        val seen = HashSet<String>()
        val rootPaths = roots.map { it.absolutePath }.toHashSet()
        val maxDepth = depth.coerceIn(1, 12)
        val containerSet = containers.map { it.trim().lowercase() }
            .filter { it.isNotEmpty() }.toHashSet()

        fun walk(dir: File) {
            val children = try {
                dir.listFiles()
            } catch (_: Exception) {
                null
            } ?: return
            for (child in children) {
                if (!child.isDirectory) continue
                // 已经被用户当作独立容器单独勾选的文件夹，不再作为本层的「游戏」重复录入。
                if (child.absolutePath in rootPaths) continue
                if (isExcluded(child.name, exclude)) continue
                // 分类 / 引擎层（如 tyranor 下的 kirikiri、ons）：再进一层，其子文件夹才是游戏。
                if (child.name.lowercase() in containerSet) {
                    walk(child)
                    continue
                }
                val key = "emulator:" + child.absolutePath
                if (!seen.add(key)) continue
                val mtime = child.lastModified()
                val cached = cache[key]
                // 快速对照：目录没动过（名字 / 大小都没变）就认为「游戏还在」，直接复用引擎与封面，跳过深挖。
                // 缓存里没有的（新游戏）或改动过的，下面照常完整深挖一次。
                if (!full && cached != null && cached.mtime != 0L && cached.mtime == mtime) {
                    result.add(GameEntry(key, child.name, cached.engine, "emulator", true, cached.coverUrl))
                    continue
                }
                val probe = probeEngine(child, maxDepth) ?: continue
                val engine = if (cached != null && cached.engine.isNotEmpty() &&
                    ScanCache.sizeClose(probe.size, cached.size)
                ) cached.engine else probe.engine
                val cover = cached?.coverUrl ?: ""
                cache.put(key, ScanCache.Rec(probe.size, mtime, child.name, engine, "emulator", true, cover, key))
                result.add(GameEntry(key, child.name, engine, "emulator", true, cover))
            }
        }

        for (root in roots) {
            if (root.isDirectory) walk(root)
        }
        return result
    }

    /** 探测结果：识别到的引擎类型 + 该目录（含 [maxDepth] 层子目录）内所有文件的总大小。 */
    private class Probe(val engine: String, val size: Long)

    /**
     * 在 dir 内向下最多 maxDepth 层探测：完全没有文件返回 null（空目录不算游戏）；
     * 否则返回识别到的引擎类型（识别不出返回空串）与目录总大小（供下次快速对照）。
     */
    private fun probeEngine(dir: File, maxDepth: Int): Probe? {
        var hasFile = false
        var hasXp3 = false
        var hasKs = false
        var hasNsa = false
        var hasRpa = false
        var hasRpy = false
        var hasPck = false
        var hasYpf = false
        var hasExe = false
        var total = 0L
        val files = try {
            dir.walkTopDown().maxDepth(maxDepth).toList()
        } catch (_: Exception) {
            emptyList()
        }
        for (f in files) {
            if (!f.isFile) continue
            hasFile = true
            total += f.length()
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
        if (!hasFile) return null
        val engine = when {
            hasXp3 -> "kirikiri"
            hasRpa || hasRpy -> "renpy"
            hasNsa || hasKs -> "nscripter"
            hasYpf -> "yuris"
            hasPck -> "godot"
            hasExe -> "pc"
            else -> ""
        }
        return Probe(engine, total)
    }
}

/**
 * 未安装的安卓包扫描 —— 在指定目录里找出 .apk 文件并录入（installed=false）。
 * 尽力从包的清单里读出真实应用名与包名：读得到就用应用名当标题、包名当稳定 key；
 * 读不到就退回文件名。已经安装在机器上的包会被跳过（那属于 AppScanner 的来源，避免重复）。
 */
object ApkFileScanner {
    private const val MAX_DEPTH = 3

    fun scan(
        context: Context,
        dirs: List<File>,
        exclude: List<String>,
        cache: ScanCache,
        full: Boolean
    ): List<GameEntry> {
        val pm = context.packageManager
        val installed = try {
            pm.getInstalledPackages(0).map { it.packageName }.toHashSet()
        } catch (_: Exception) {
            HashSet()
        }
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
                if (!f.name.lowercase().endsWith(".apk")) continue
                val size = f.length()
                val mtime = f.lastModified()
                val pathKey = "apkfile:" + f.absolutePath.lowercase()
                val cached = cache[pathKey]
                // 快速对照：文件没动过就跳过「解析安装包」这一步（解析较慢），直接用缓存结果。
                if (!full && cached != null && (cached.mtime == mtime || ScanCache.sizeClose(size, cached.size))) {
                    if (seen.add(cached.entryKey)) {
                        result.add(
                            GameEntry(
                                key = cached.entryKey,
                                title = cached.title,
                                engine = cached.engine,
                                source = "apk",
                                installed = false,
                                coverUrl = cached.coverUrl
                            )
                        )
                    }
                    continue
                }
                val info = try {
                    pm.getPackageArchiveInfo(f.absolutePath, 0)
                } catch (_: Exception) {
                    null
                }
                val pkg = info?.packageName
                if (pkg != null && pkg in installed) continue // 已装好的算 App 来源，跳过
                if (pkg != null && pkg == context.packageName) continue
                val label = try {
                    info?.applicationInfo?.let { pm.getApplicationLabel(it).toString() }
                } catch (_: Exception) {
                    null
                }
                val title = label?.ifBlank { null } ?: f.name.dropLast(4)
                if (isExcluded(title, exclude)) continue
                val key = "apk:" + (pkg ?: f.absolutePath.lowercase())
                if (!seen.add(key)) continue
                cache.put(pathKey, ScanCache.Rec(size, mtime, title, "android", "apk", false, "", key))
                result.add(
                    GameEntry(
                        key = key,
                        title = title,
                        engine = "android",
                        source = "apk",
                        installed = false
                    )
                )
            }
        }
        return result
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
