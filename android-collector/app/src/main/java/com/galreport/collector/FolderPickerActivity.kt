package com.galreport.collector

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import java.io.File

/**
 * 「选择文件夹」：像文件管理器一样层层进入，勾选想要的文件夹。
 *
 * 支持两种目标（用 [EXTRA_TARGET] 指定）：
 *  - [TARGET_GAME]（默认）：勾选的目录作为「游戏根目录」，其子文件夹按游戏录入；
 *  - [TARGET_DOWNLOAD]：勾选的目录作为「下载 / 资源目录」，用于识别压缩包与未安装 apk。
 *
 * 首层会列出**所有存储卷**（内置存储 + 外置 SD 卡 / U 盘），因此游戏文件夹、安装包、压缩包
 * 无论在机身存储还是存储卡里都能被勾选到。读取外置存储需要「所有文件访问」权限。
 */
class FolderPickerActivity : AppCompatActivity() {
    private lateinit var prefs: Prefs
    private lateinit var tvPath: TextView
    private lateinit var tvSelCount: TextView
    private lateinit var lvFolders: ListView
    private lateinit var adapter: FolderAdapter

    private val target: String
        get() = intent.getStringExtra(EXTRA_TARGET) ?: TARGET_GAME

    /** true=正在展示「存储卷」列表（内置存储 / SD 卡）；false=已进入某个目录。 */
    private var atVolumes = true
    private var currentPath: String = ""
    private val selected = LinkedHashSet<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_folder_picker)
        prefs = Prefs(this)
        selected.addAll(if (isDownloadTarget) prefs.downloadDirs else prefs.gameDirs)

        setTitle(if (isDownloadTarget) R.string.folder_title_download else R.string.folder_title)
        findViewById<TextView>(R.id.tvFolderHint)
            .setText(if (isDownloadTarget) R.string.folder_hint_download else R.string.folder_hint)

        tvPath = findViewById(R.id.tvFolderPath)
        tvSelCount = findViewById(R.id.tvSelCount)
        lvFolders = findViewById(R.id.lvFolders)
        adapter = FolderAdapter()
        lvFolders.adapter = adapter

        findViewById<Button>(R.id.btnFolderUp).setOnClickListener { goUp() }
        findViewById<Button>(R.id.btnPickCurrent).setOnClickListener { toggle(currentPath) }
        findViewById<Button>(R.id.btnSaveFolders).setOnClickListener { save() }
        findViewById<Button>(R.id.btnCancelFolders).setOnClickListener { finish() }

        refresh()
    }

    private val isDownloadTarget: Boolean get() = target == TARGET_DOWNLOAD

    /**
     * 枚举所有可浏览的存储卷根目录：
     *  - 内置存储（`/storage/emulated/0`）；
     *  - 外置 SD 卡 / U 盘（通过 app 专属目录反推卷根，如 `/storage/XXXX-XXXX`）。
     */
    private fun storageRoots(): List<File> {
        val roots = LinkedHashSet<String>()
        try {
            val primary = getExternalFilesDir(null)?.absolutePath
            android.os.Environment.getExternalStorageDirectory()?.absolutePath?.let { roots.add(it) }
            @Suppress("DEPRECATION")
            val all = getExternalFilesDirs(null)
            for (d in all) {
                if (d == null) continue
                val p = d.absolutePath
                val idx = p.indexOf("/Android/")
                roots.add(if (idx > 0) p.substring(0, idx) else p)
            }
            if (primary != null) {
                val idx = primary.indexOf("/Android/")
                roots.add(if (idx > 0) primary.substring(0, idx) else primary)
            }
        } catch (_: Exception) {
            roots.add("/storage/emulated/0")
        }
        return roots.map { File(it) }.filter { it.isDirectory }
    }

    private fun goUp() {
        if (atVolumes) return
        val parent = File(currentPath).parentFile
        if (parent == null || storageRoots().any { it.absolutePath == currentPath }) {
            // 已到某个存储卷根，退回「存储卷」列表。
            atVolumes = true
            currentPath = ""
        } else {
            currentPath = parent.absolutePath
        }
        refresh()
    }

    private fun enter(dir: File) {
        atVolumes = false
        currentPath = dir.absolutePath
        refresh()
    }

    private fun toggle(path: String) {
        if (path.isEmpty()) return
        if (!selected.add(path)) selected.remove(path)
        updateCount()
    }

    private fun displayFolders(): List<File> {
        if (atVolumes) return storageRoots()
        val dir = File(currentPath)
        val children: List<File> = try {
            dir.listFiles()?.toList()
        } catch (_: Exception) {
            null
        } ?: emptyList()
        return children.filter { it.isDirectory && !it.isHidden }
            .sortedBy { it.name.lowercase() }
    }

    private fun refresh() {
        val folders = displayFolders()
        if (atVolumes) {
            tvPath.text = getString(R.string.folder_volumes)
        } else {
            tvPath.text = currentPath
            if (folders.isEmpty() && !File(currentPath).canRead()) {
                tvPath.append("（无权限，请先授予「所有文件访问」）")
            }
        }
        adapter.setItems(folders)
        updateCount()
    }

    private fun updateCount() {
        tvSelCount.text = getString(R.string.folder_selected_count, selected.size)
        adapter.notifyDataSetChanged()
    }

    private fun save() {
        if (isDownloadTarget) {
            prefs.downloadDirs = selected.toList()
        } else {
            prefs.gameDirs = selected.toList()
        }
        val what = if (isDownloadTarget) "下载 / 资源目录" else "游戏文件夹"
        val msg = if (selected.isEmpty()) {
            "已保存：未选择任何$what"
        } else {
            "已保存：${selected.size} 个$what（含其子目录）"
        }
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
        finish()
    }

    private inner class FolderAdapter : BaseAdapter() {
        private var items: List<File> = emptyList()

        fun setItems(list: List<File>) {
            items = list
            notifyDataSetChanged()
        }

        override fun getCount(): Int = items.size
        override fun getItem(position: Int): Any = items[position]
        override fun getItemId(position: Int): Long = items[position].absolutePath.hashCode().toLong()

        override fun getView(position: Int, convertView: View?, parent: ViewGroup?): View {
            val view = convertView
                ?: LayoutInflater.from(this@FolderPickerActivity)
                    .inflate(R.layout.item_folder, parent, false)
            val dir = items[position]
            view.findViewById<TextView>(R.id.tvFolderName).apply {
                // 「存储卷」层级：点条目进入该卷；否则进入子目录。
                text = if (atVolumes) {
                    val label = if (dir.absolutePath == "/storage/emulated/0") "内置存储" else "存储卡 / U 盘"
                    "${dir.name}（$label）"
                } else {
                    dir.name
                }
                setOnClickListener { enter(dir) }
            }
            view.findViewById<CheckBox>(R.id.cbFolderPick).apply {
                setOnCheckedChangeListener(null)
                isChecked = selected.contains(dir.absolutePath)
                setOnCheckedChangeListener { _, checked ->
                    if (checked) selected.add(dir.absolutePath) else selected.remove(dir.absolutePath)
                    updateCount()
                }
            }
            return view
        }
    }

    companion object {
        const val EXTRA_TARGET = "target"
        const val TARGET_GAME = "game"
        const val TARGET_DOWNLOAD = "download"
    }
}
