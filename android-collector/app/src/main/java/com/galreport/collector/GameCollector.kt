package com.galreport.collector

import android.content.Context
import java.io.File

/**
 * 汇总三类采集结果，并对没有封面的条目联网补封面。
 *
 * @param full true = 完整扫描（每周自动一次 / 手动触发）：所有条目都深挖一次；
 *             false = 日常快速对照：缓存里已存在且**名字 + 大小**没变的条目直接复用（跳过深挖与联网），
 *             **新出现或改动过的条目仍然完整扫描**。
 */
object GameCollector {
    fun collect(context: Context, prefs: Prefs, full: Boolean): List<GameEntry> {
        val byKey = LinkedHashMap<String, GameEntry>()
        val cache = ScanCache(context)
        val exclude = prefs.excludeKeywords

        val downloadDirs = prefs.downloadDirs.map { File(it) }
        if (prefs.scanArchives) {
            for (g in ArchiveScanner.scan(downloadDirs, prefs.keywords, exclude, cache, full)) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanApkFiles) {
            for (g in ApkFileScanner.scan(context, downloadDirs, exclude, cache, full)) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanEmulator) {
            for (g in EmulatorScanner.scan(
                prefs.gameDirs.map { File(it) },
                prefs.scanDepth,
                exclude,
                prefs.containerNames,
                cache,
                full
            )) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanApps) {
            for (g in AppScanner.scan(context, prefs.keywords, prefs.onlyGameApps, prefs.selectedAppPackages, exclude)) {
                byKey[g.key] = g
            }
        }

        cache.flush()

        if (prefs.lookupCover) {
            val resolver = CoverResolver(prefs)
            for (entry in byKey.values.toList()) {
                if (entry.coverUrl.isEmpty()) {
                    val url = resolver.resolve(entry.title)
                    if (url.isNotEmpty()) byKey[entry.key] = entry.copy(coverUrl = url)
                }
            }
        }
        return byKey.values.toList()
    }
}
