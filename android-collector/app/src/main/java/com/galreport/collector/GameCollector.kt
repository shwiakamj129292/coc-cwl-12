package com.galreport.collector

import android.content.Context
import java.io.File

/** 汇总三类采集结果，并对没有封面的条目联网补封面。 */
object GameCollector {
    fun collect(context: Context, prefs: Prefs): List<GameEntry> {
        val byKey = LinkedHashMap<String, GameEntry>()

        val exclude = prefs.excludeKeywords
        if (prefs.scanArchives) {
            for (g in ArchiveScanner.scan(prefs.downloadDirs.map { File(it) }, prefs.keywords, exclude)) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanApkFiles) {
            for (g in ApkFileScanner.scan(context, prefs.downloadDirs.map { File(it) }, exclude)) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanEmulator) {
            for (g in EmulatorScanner.scan(
                prefs.gameDirs.map { File(it) },
                prefs.scanDepth,
                exclude,
                prefs.containerNames
            )) {
                byKey[g.key] = g
            }
        }
        if (prefs.scanApps) {
            for (g in AppScanner.scan(context, prefs.keywords, prefs.onlyGameApps, prefs.selectedAppPackages, exclude)) {
                byKey[g.key] = g
            }
        }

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
