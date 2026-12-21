package com.galreport.collector

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.StrictMode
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
 *   - `archive:<文件名>`         → 在下载目录里找到该压缩包并在文件管理器里定位它所在的文件夹；
 *   - `emulator:<目录>`          → 在文件管理器里定位到该游戏目录（失败则复制路径）。
 *
 * 本 Activity 不显示界面（透明主题），处理完即结束；定位文件夹失败时弹一个可关闭的提示框。
 */
class OpenTargetActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 有些文件管理器（如小米）只认 file:// 形式的「打开文件夹」，而安卓 7 起默认会拦截
        // App 向外传 file://。这里清空 VmPolicy 以放开这一限制；本页用完即退，影响可忽略。
        try {
            StrictMode.setVmPolicy(StrictMode.VmPolicy.Builder().build())
        } catch (_: Exception) {
        }

        val key = intent?.data?.getQueryParameter("key").orEmpty()
        if (key.isBlank()) {
            finish()
            return
        }
        val title = intent?.data?.getQueryParameter("title").orEmpty()
        // handle 返回 true 表示「已经处理完（启动了目标 / 弹了 Toast）」，可以直接结束本页；
        // 返回 false 表示还有一个提示框正显示着，等它关闭后再结束。
        val done = try {
            handle(key, title)
        } catch (_: Exception) {
            toast("打开失败：$key")
            true
        }
        if (done) finish()
    }

    private fun handle(key: String, title: String): Boolean = when {
        key.startsWith("app:") -> { launchPackage(key.substringAfter(':'), title); true }
        key.startsWith("apk:") -> {
            val rest = key.substringAfter(':')
            // apk: 后面可能是包名，也可能是（无法取到包名时的）路径。
            if (looksLikePackage(rest)) openPackageOrFile(rest, title) else openFileByPath(rest, title)
            true
        }
        key.startsWith("apkfile:") -> { openFileByPath(key.substringAfter(':'), title); true }
        key.startsWith("archive:") -> locateArchive(key.substringAfter(':'))
        key.startsWith("emulator:") -> locatePath(key.substringAfter(':'))
        else -> { copyAndToast(key, "这条记录没有可打开的位置，已复制内容"); true }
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

    /** 打开一条「安装包」来源的游戏：装了就直接启动；没装就去下载目录里找到同包名的
     *  安装包并打开（触发安装），而不是干巴巴地提示「未安装」。 */
    private fun openPackageOrFile(pkg: String, title: String) {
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
                // 落到下面去找安装包文件
            }
        }
        val prefs = Prefs(this)
        val dirs = (prefs.downloadDirs + prefs.gameDirs).map { File(it) }
        val apk = dirs.asSequence()
            .flatMap { walkFiles(it).asSequence() }
            .firstOrNull { it.isFile && it.name.lowercase().endsWith(".apk") && packageNameOf(it) == pkg }
        if (apk != null) {
            openFile(apk, title.ifBlank { apk.name })
            return
        }
        toast("没有找到应用「${title.ifBlank { pkg }}」，也没在下载目录里找到它的安装包")
    }

    /** 读出一个 .apk 文件的包名（读不到返回 null）。 */
    private fun packageNameOf(apk: File): String? = try {
        packageManager.getPackageArchiveInfo(apk.absolutePath, 0)?.packageName
    } catch (_: Exception) {
        null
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
    private fun locateArchive(name: String): Boolean {
        val prefs = Prefs(this)
        val roots = (prefs.downloadDirs + prefs.gameDirs).map { File(it) }
        val want = name.lowercase()
        val found = roots.asSequence()
            .flatMap { walkFiles(it).asSequence() }
            .firstOrNull { it.isFile && it.name.lowercase() == want }
        return if (found != null) {
            locateFolder(found.parentFile ?: found)
        } else {
            copyAndToast(name, "没在下载目录里找到这个压缩包，已复制文件名")
            true
        }
    }

    /** 打开并定位到某个目录（大小写不敏感地还原真实路径）。 */
    private fun locatePath(path: String): Boolean {
        val dir = resolvePath(path)
        if (dir == null || !dir.exists()) {
            copyAndToast(path, "目录不存在（可能已移动 / 删除），已复制路径")
            return true
        }
        return locateFolder(dir)
    }

    /**
     * 在文件管理器里定位到一个文件夹。安卓没有统一的「打开文件夹」标准，
     * 各家文件管理器支持的方式都不一样，这里按「最可能命中」的顺序逐个尝试：
     *
     *   1. 小米 / 红米（MIUI、HyperOS）自带文件管理器：只认直接指定它的 Activity + 纯路径；
     *   2. 通用 file:// + resource/folder（ES、RE 等第三方文件管理器）；
     *   3. 通用 content:// + resource/folder（华为等，仅当真有应用能处理时）。
     *
     * 都不行时，把路径复制到剪贴板并弹一个提示框（不再一闪而过）。
     */
    private fun locateFolder(dir: File): Boolean {
        // 1) 小米 / 红米自带文件管理器（国内版 com.android.fileexplorer、海外版 com.mi.android.globalFileexplorer）。
        for ((pkg, cls) in MIUI_FOLDER_TARGETS) {
            if (startFolderByComponent(pkg, cls, dir)) return true
        }

        // 2) 通用：file:// + resource/folder。
        if (startFolderByFileUri(dir)) return true

        // 3) 通用：content:// + resource/folder，只在真有应用能处理时打开，免得又弹一堆网盘选项。
        if (startFolderByContentUri(dir)) return true

        // 兜底：复制路径 + 弹提示（提示框关掉后再结束本页）。
        showCopyDialog(
            dir.absolutePath,
            "本机没有能直接定位文件夹的文件管理器。路径已复制到剪贴板，" +
                "打开「文件管理」进入对应目录即可看到它。"
        )
        return false
    }

    /** 直接用组件名调起某个文件管理器并定位到目录（小米文件管理器唯一认的方式）。 */
    private fun startFolderByComponent(pkg: String, cls: String, dir: File): Boolean = try {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setClassName(pkg, cls)
            setData(Uri.parse(dir.absolutePath))
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
        true
    } catch (_: Exception) {
        false
    }

    /** 用 file:// + resource/folder 打开文件夹（部分第三方文件管理器支持）。 */
    private fun startFolderByFileUri(dir: File): Boolean = try {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.fromFile(dir), "resource/folder")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (intent.resolveActivity(packageManager) == null) false
        else {
            startActivity(intent)
            true
        }
    } catch (_: Exception) {
        false
    }

    /** 用 content://（FileProvider）+ resource/folder 打开文件夹（华为等支持）。 */
    private fun startFolderByContentUri(dir: File): Boolean {
        val uri = contentUri(dir) ?: return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "resource/folder")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val handlers = try {
                packageManager.queryIntentActivities(intent, 0)
            } catch (_: Exception) {
                emptyList()
            }
            if (handlers.isEmpty()) false
            else {
                startActivity(intent)
                true
            }
        } catch (_: Exception) {
            false
        }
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
            // 只有一个应用能打开时别再多弹一次选择框（安装包通常只有系统安装器）。
            val handlers = try {
                packageManager.queryIntentActivities(intent, 0)
            } catch (_: Exception) {
                emptyList()
            }
            if (handlers.size > 1) startActivity(Intent.createChooser(intent, "打开「${title.ifBlank { file.name }}」"))
            else startActivity(intent)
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

    private fun copyText(text: String) {
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("path", text))
        } catch (_: Exception) {
        }
    }

    private fun copyAndToast(text: String, message: String) {
        copyText(text)
        toast(message)
    }

    /** 复制路径并弹一个需要手动关闭的提示框（比一闪而过的 Toast 更容易看到）。 */
    private fun showCopyDialog(path: String, message: String) {
        copyText(path)
        try {
            AlertDialog.Builder(this)
                .setTitle("已复制路径")
                .setMessage("$message\n\n路径：\n$path")
                .setPositiveButton("知道了") { _, _ -> finish() }
                .setOnCancelListener { finish() }
                .show()
        } catch (_: Exception) {
            toast(message)
            finish()
        }
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    }

    private companion object {
        // 小米 / 红米自带文件管理器的「打开并定位文件夹」组件（国内版 / 海外版、新旧两个类名）。
        val MIUI_FOLDER_TARGETS = listOf(
            "com.android.fileexplorer" to "com.android.fileexplorer.activity.FileActivity",
            "com.android.fileexplorer" to "com.android.fileexplorer.FileExplorerTabActivity",
            "com.mi.android.globalFileexplorer" to "com.android.fileexplorer.activity.FileActivity",
            "com.mi.android.globalFileexplorer" to "com.android.fileexplorer.FileExplorerTabActivity",
        )
    }
}
