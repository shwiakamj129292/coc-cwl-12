package com.galreport.translate

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * 在线翻译：走「OpenAI 兼容」的 /chat/completions 接口。
 *
 * 凡是兼容这套协议的服务都能直接用——Google Gemini、智谱 GLM、DeepSeek、OpenAI 等，
 * 只要在设置里填对 Base URL + API Key + 模型名即可切换，无需为每家单独适配。
 *
 * 用 HttpURLConnection 手写请求，不额外引入依赖（包体更小、构建更稳）。
 * 任何一步失败都返回 null，由调用方回退到端侧离线模型，保证「没网也能翻」。
 */
object OnlineTranslator {

    private const val PREFS = "online_translate"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_BASE_URL = "base_url"
    private const val KEY_API_KEY = "api_key"
    private const val KEY_MODEL = "model"

    /** 默认接口地址：智谱 GLM（有免费额度），Base URL 到 /v4 为止，代码会自动补 /chat/completions。 */
    const val DEFAULT_BASE_URL = "https://open.bigmodel.cn/api/paas/v4"

    /** 默认模型：glm-4-flash（免费）。 */
    const val DEFAULT_MODEL = "glm-4-flash"

    data class Config(val baseUrl: String, val apiKey: String, val model: String) {
        val usable: Boolean
            get() = apiKey.isNotBlank() && baseUrl.isNotBlank() && model.isNotBlank()
    }

    fun load(context: Context): Config {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return Config(
            baseUrl = sp.getString(KEY_BASE_URL, "")?.trim().orEmpty(),
            apiKey = sp.getString(KEY_API_KEY, "")?.trim().orEmpty(),
            model = sp.getString(KEY_MODEL, "")?.trim().orEmpty(),
        )
    }

    fun save(context: Context, enabled: Boolean, baseUrl: String, apiKey: String, model: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_ENABLED, enabled)
            .putString(KEY_BASE_URL, baseUrl.trim())
            .putString(KEY_API_KEY, apiKey.trim())
            .putString(KEY_MODEL, model.trim())
            .apply()
    }

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false)

    /** 翻译一句；成功返回译文，失败（未启用 / 未配置 / 网络或接口出错）返回 null。 */
    suspend fun translate(context: Context, text: String): String? = withContext(Dispatchers.IO) {
        if (!isEnabled(context)) return@withContext null
        val cfg = load(context)
        if (!cfg.usable) return@withContext null
        runCatching { request(cfg, text) }.getOrNull()
    }

    private fun request(cfg: Config, text: String): String? {
        val url = URL(cfg.baseUrl.trimEnd('/') + "/chat/completions")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8_000
            readTimeout = 15_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Authorization", "Bearer ${cfg.apiKey}")
        }
        return try {
            val payload = JSONObject().apply {
                put("model", cfg.model)
                put("temperature", 0)
                put("stream", false)
                put(
                    "messages",
                    JSONArray().apply {
                        put(JSONObject().apply {
                            put("role", "system")
                            put("content", SYSTEM_PROMPT)
                        })
                        put(JSONObject().apply {
                            put("role", "user")
                            put("content", text)
                        })
                    }
                )
            }
            BufferedOutputStream(conn.outputStream).use {
                it.write(payload.toString().toByteArray(Charsets.UTF_8))
            }
            if (conn.responseCode !in 200..299) return null
            val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val content = JSONObject(raw)
                .optJSONArray("choices")
                ?.optJSONObject(0)
                ?.optJSONObject("message")
                ?.optString("content")
                ?.trim()
            content?.takeIf { it.isNotBlank() }
        } finally {
            conn.disconnect()
        }
    }

    private const val SYSTEM_PROMPT =
        "你是日译中翻译引擎。把用户给出的日文翻译成自然、地道、口语化的简体中文，" +
            "保持原意与语气，人名和专有名词照译。只输出译文本身，" +
            "不要解释、不要加引号、不要注音、不要输出原文。"
}
