package com.galreport.collector

import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ListView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

/**
 * 「选择要记录的 App」：列出本机可启动的应用，勾选哪些就只录入哪些。
 * 不勾选任何应用时，退回默认规则（已知模拟器 / 游戏分类 / 关键词）自动识别。
 */
class AppPickerActivity : AppCompatActivity() {
    private lateinit var prefs: Prefs
    private lateinit var lvApps: ListView
    private lateinit var etFilter: EditText
    private lateinit var adapter: ArrayAdapter<String>

    private data class AppRow(val label: String, val pkg: String)

    private val all = ArrayList<AppRow>()
    private var displayed: List<AppRow> = emptyList()
    private val checked = LinkedHashSet<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_app_picker)
        prefs = Prefs(this)
        checked.addAll(prefs.selectedAppPackages)

        lvApps = findViewById(R.id.lvApps)
        etFilter = findViewById(R.id.etFilter)

        adapter = ArrayAdapter(this, android.R.layout.simple_list_item_multiple_choice, ArrayList())
        lvApps.adapter = adapter
        lvApps.choiceMode = ListView.CHOICE_MODE_MULTIPLE

        lvApps.setOnItemClickListener { _, _, position, _ ->
            val pkg = displayed.getOrNull(position)?.pkg ?: return@setOnItemClickListener
            if (!checked.add(pkg)) checked.remove(pkg)
            lvApps.setItemChecked(position, checked.contains(pkg))
        }

        etFilter.addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(s: Editable?) = refresh()
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })

        findViewById<Button>(R.id.btnSelectAll).setOnClickListener {
            displayed.forEach { checked.add(it.pkg) }
            refresh()
        }
        findViewById<Button>(R.id.btnClearSel).setOnClickListener {
            checked.clear()
            refresh()
        }
        findViewById<Button>(R.id.btnSaveSel).setOnClickListener { save() }
        findViewById<Button>(R.id.btnCancelSel).setOnClickListener { finish() }

        loadApps()
        refresh()
    }

    private fun loadApps() {
        val pm = packageManager
        val self = packageName
        val selected = prefs.selectedAppPackages
        for (ai in pm.getInstalledApplications(0)) {
            if (ai.packageName == self) continue
            val launchable = pm.getLaunchIntentForPackage(ai.packageName) != null
            if (!launchable && !selected.contains(ai.packageName)) continue
            val label = try {
                pm.getApplicationLabel(ai).toString()
            } catch (_: Exception) {
                ai.packageName
            }
            all.add(AppRow(label, ai.packageName))
        }
        all.sortBy { it.label.lowercase() }
    }

    private fun refresh() {
        val q = etFilter.text.toString().trim().lowercase()
        displayed = if (q.isEmpty()) all.toList()
        else all.filter { it.label.lowercase().contains(q) || it.pkg.lowercase().contains(q) }

        adapter.clear()
        adapter.addAll(displayed.map { "${it.label}\n${it.pkg}" })
        adapter.notifyDataSetChanged()

        for (i in displayed.indices) {
            lvApps.setItemChecked(i, checked.contains(displayed[i].pkg))
        }
    }

    private fun save() {
        prefs.selectedAppPackages = checked
        val msg = if (checked.isEmpty()) {
            "已保存：未勾选任何 App，将按默认规则自动识别"
        } else {
            "已保存：只录入勾选的 ${checked.size} 个 App"
        }
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
        finish()
    }
}
