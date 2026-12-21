package com.galreport.collector

import android.os.Bundle
import android.os.Environment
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
 * 「选择游戏文件夹」：像文件管理器一样层层进入，勾选想要的文件夹作为游戏根目录。
 * 勾选的目录（及其下若干层子目录）都会被扫描录入；未勾选的一律不扫。
 */
class FolderPickerActivity : AppCompatActivity() {
    private lateinit var prefs: Prefs
    private lateinit var tvPath: TextView
    private lateinit var tvSelCount: TextView
    private lateinit var lvFolders: ListView
    private lateinit var adapter: FolderAdapter

    private var currentPath: String = ""
    private val selected = LinkedHashSet<String>()

    private val rootPath: String
        get() = Environment.getExternalStorageDirectory()?.absolutePath ?: "/storage/emulated/0"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_folder_picker)
        prefs = Prefs(this)
        selected.addAll(prefs.gameDirs)
        currentPath = rootPath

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

    private fun goUp() {
        val parent = File(currentPath).parentFile ?: return
        if (currentPath == rootPath) return
        currentPath = parent.absolutePath
        refresh()
    }

    private fun enter(dir: File) {
        currentPath = dir.absolutePath
        refresh()
    }

    private fun toggle(path: String) {
        if (!selected.add(path)) selected.remove(path)
        updateCount()
    }

    private fun displayFolders(): List<File> {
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
        tvPath.text = currentPath
        if (folders.isEmpty() && !File(currentPath).canRead()) {
            tvPath.append("（无权限，请先授予「所有文件访问」）")
        }
        adapter.setItems(folders)
        updateCount()
    }

    private fun updateCount() {
        tvSelCount.text = getString(R.string.folder_selected_count, selected.size)
        adapter.notifyDataSetChanged()
    }

    private fun save() {
        prefs.gameDirs = selected.toList()
        val msg = if (selected.isEmpty()) {
            "已保存：未选择任何文件夹（不会扫描解压目录）"
        } else {
            "已保存：${selected.size} 个游戏文件夹（含其子目录）"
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
                text = dir.name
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
}
