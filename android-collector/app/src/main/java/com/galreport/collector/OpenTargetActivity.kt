package com.galreport.collector

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File

/**
 * 接收网站通过自定义 scheme 发来的「打开这条游戏」请求：
 *
 *     galcollector://open?key=<游戏 key>&title=<游戏名>
 *
 * 网页本身无权访问本机文件，只能把这条游戏的 key 交给本 App，由本 App 在本机执行跳转：
 *   - `app:<包名>` / `apk:<包名>` → 直接启动已安装的应用；
 *   - `apkfile:<路径>`           → 用系统「打开方式」打开安装包（触发安装）；
 *   - `archive:<文件名>`         → 在下载目录里找到该压缩包并用「打开方式」打开；
 *   - `emulator:<目录>`          → 用文件管理器定位到该游戏目录（失败则复制路径）。
 *
 * 本 Activity 不显示界面（透明主题、处理完即结束），只在必要时弹 Toast。
 */
class OpenTargetActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val key = intent?.data?.getQueryParameter("key").orEmpty()
        if (key.isBlank()) {
            finish()
            return
        }
        val title = intent?.data?.getQueryParameter("title").orEmpty()
        try {
            handle(key, title)
        } catch (_: Exception) {
            toast("打开失败：$key")
        } finally {
            finish()
        }
    }

    private fun handle(key: String, title: String) {
        when {
            key.startsWith("app:") -> launchPackage(key.substringAfter(':'), title)
            key.startsWith("apk:") -> {
                val rest = key.substringAfter(':')
                // apk: 后面可能是包名，也可能是（无法取到包名时的）路径。
                if (looksLikePackage(rest)) launchPackage(rest, title) else openFileByPath(rest, title)
            }
            key.startsWith("apkfile:") -> openFileByPath(key.substringAfter(':'), title)
            key.startsWith("archive:") -> openArchive(key.substringAfter(':'), title)
            key.startsWith("emulator:") -> openFolder(key.substringAfter(':'))
            else -> copyAndToast(key, "这条记录没有可打开的位置，已复制内容")
        }
    }

    /** 包名形如 com.example.game：不含斜杠、且至少有一个点。 */
    private fun looksLikePackage(s: String): Boolean =
        s.isNotBlank() && !s.contains('/') && s.contains('.') && !s.startsWith("/")

    /** 启动已安装的应用；找不到就提示。 */
    private fun launchPackage(pkg: String, title: String) {
        val launchIntent = try {
            packageManager.getLaunchIntentForPackage(pkg)
        } catch (_: Exception) {
            null
        }
        if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                startActivity(launchIntent)
                return
            } catch (_: Exception) {
                // 落到下面统一提示
            }
        }
        toast("没有找到应用「${title.ifBlank { pkg }}」，可能还没安装")
    }

    /** 打开一个文件路径（大小写不敏感地还原真实路径）。 */
    private fun openFileByPath(path: String, title: String) {
        val file = resolvePath(path)
        if (file == null || !file.exists()) {
            copyAndToast(path, "文件不存在（可能已移动 / 删除），已复制路径")
            return
        }
        openFile(file, title)
    }

    /** 压缩包 key 只存了文件名：在已配置的下载 / 游戏目录里按名字找出来，
     *  然后直接在文件管理器里定位到它所在的文件夹（不再弹「打开方式」让用户选）。 */
    private fun openArchive(name: String, title: String) {
        val prefs = Prefs(this)
        val roots = (prefs.downloadDirs + prefs.gameDirs).map { File(it) }
        val want = name.lowercase()
        val found = roots.asSequence()
            .flatMap { walkFiles(it).asSequence() }
            .firstOrNull { it.isFile && it.name.lowercase() == want }
        if (found != null) {
            locateFolder(found.parentFile ?: found)
        } else {
            copyAndToast(name, "没在下载目录里找到这个压缩包，已复制文件名")
        }
    }

    /** 用文件管理器打开并定位到某个文件夹；没有能处理「文件夹」的应用时复制路径。 */
    private fun openFolder(path: String) {
        val dir = resolvePath(path)
        if (dir == null || !dir.exists()) {
            copyAndToast(path, "目录不存在（可能已移动 / 删除），已复制路径")
            return
        }
        locateFolder(dir)
    }

    private fun locateFolder(dir: File) {
        val uri = contentUri(dir)
        if (uri != null) {
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "resource/folder")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            // 只挑真正能处理「文件夹」的应用，避免又把解压 / 网盘那些无关选项一起弹出来。
            val handlers = try {
                packageManager.queryIntentActivities(intent, 0)
            } catch (_: Exception) {
                emptyList()
            }
            if (handlers.isNotEmpty()) {
                try {
                    startActivity(intent)
                    return
                } catch (_: Exception) {
                }
            }
        }
        copyAndToast(dir.absolutePath, "已复制目录路径，请到文件管理器里打开")
    }

    /** 用系统「打开方式」打开一个文件（经 FileProvider 授权）。 */
    private fun openFile(file: File, title: String) {
        val uri = contentUri(file)
        if (uri == null) {
            copyAndToast(file.absolutePath, "无法共享该文件，已复制路径")
            return
        }
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeOf(file.name))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            startActivity(Intent.createChooser(intent, "打开「${title.ifBlank { file.name }}」"))
        } catch (_: Exception) {
            copyAndToast(file.absolutePath, "没有能打开它的应用，已复制路径")
        }
    }

    private fun contentUri(file: File): Uri? =
        try {
            FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
        } catch (_: Exception) {
            null
        }

    /**
     * 把 key 里的路径还原成真实 File：采集时压缩包 / 安装包路径被转成了小写，
     * 这里若直接找不到，就逐段按大小写不敏感匹配还原。
     */
    private fun resolvePath(raw: String): File? {
        val direct = File(raw)
        if (direct.exists()) return direct
        if (!raw.startsWith("/")) return direct
        var current = File("/")
        for (part in raw.trim('/').split('/')) {
            if (part.isEmpty()) continue
            val children = try {
                current.listFiles()
            } catch (_: Exception) {
                null
            } ?: return null
            val match = children.firstOrNull { it.name.equals(part, ignoreCase = true) } ?: return null
            current = match
        }
        return current
    }

    /** 递归列出目录下所有文件（限制层数，避免深目录卡顿）。 */
    private fun walkFiles(root: File, maxDepth: Int = 5): List<File> {
        if (!root.isDirectory) return emptyList()
        val out = ArrayList<File>()
        val stack = ArrayDeque<Pair<File, Int>>()
        stack.addLast(root to 0)
        while (stack.isNotEmpty()) {
            val (dir, depth) = stack.removeLast()
            val children = try {
                dir.listFiles()
            } catch (_: Exception) {
                null
            } ?: continue
            for (child in children) {
                if (child.isFile) out.add(child)
                else if (child.isDirectory && depth < maxDepth) stack.addLast(child to (depth + 1))
            }
        }
        return out
    }

    private fun mimeOf(name: String): String {
        val lower = name.lowercase()
        return when {
            lower.endsWith(".apk") -> "application/vnd.android.package-archive"
            lower.endsWith(".zip") -> "application/zip"
            lower.endsWith(".rar") -> "application/x-rar-compressed"
            lower.endsWith(".7z") -> "application/x-7z-compressed"
            lower.endsWith(".tar.gz") || lower.endsWith(".tgz") -> "application/gzip"
            lower.endsWith(".tar.bz2") -> "application/x-bzip2"
            lower.endsWith(".tar.xz") -> "application/x-xz"
            lower.endsWith(".tar") -> "application/x-tar"
            lower.endsWith(".exe") -> "application/vnd.microsoft.portable-executable"
            else -> "application/octet-stream"
        }
    }

    private fun copyAndToast(text: String, message: String) {
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("path", text))
        } catch (_: Exception) {
        }
        toast(message)
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    }
}
