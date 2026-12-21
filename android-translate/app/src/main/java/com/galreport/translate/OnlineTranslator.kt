package com.galreport.translate

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException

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

    /** 测试连接用的一句日文（正常应译成「你好，今天天气真不错。」）。 */
    const val TEST_SENTENCE = "こんにちは、今日はいい天気ですね。"

    /** 常见服务商预设：一键把接口地址与模型名填好，用户只需再粘上自己的 API Key。 */
    data class Preset(val label: String, val baseUrl: String, val model: String)

    val presets: List<Preset> = listOf(
        Preset("智谱 GLM（免费）", "https://open.bigmodel.cn/api/paas/v4", "glm-4-flash"),
        Preset("DeepSeek", "https://api.deepseek.com/v1", "deepseek-chat"),
        Preset("Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-2.0-flash"),
    )

    data class Config(val baseUrl: String, val apiKey: String, val model: String) {
        val usable: Boolean
            get() = apiKey.isNotBlank() && baseUrl.isNotBlank() && model.isNotBlank()
    }

    /** 测试连接的结果：ok=true 时 message 是译文；ok=false 时 message 是「为什么没通」。 */
    data class TestResult(val ok: Boolean, val message: String)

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

    /** 翻译一句；成功返回译文，失败（未启用 / 未配置 / 网络或接口出错）返回 null，由调用方回退离线模型。 */
    suspend fun translate(context: Context, text: String): String? = withContext(Dispatchers.IO) {
        if (!isEnabled(context)) return@withContext null
        val cfg = load(context)
        if (!cfg.usable) return@withContext null
        runCatching { requestOrThrow(cfg, text) }.getOrNull()
    }

    /**
     * 测试连接：拿「当前输入框里的」配置真发一次翻译请求，直接告诉用户到底通不通。
     * 这样用户不用开游戏、不用猜，点一下就知道在线翻译有没有配成功。
     */
    suspend fun test(
        baseUrl: String,
        apiKey: String,
        model: String,
        sample: String = TEST_SENTENCE,
    ): TestResult = withContext(Dispatchers.IO) {
        if (baseUrl.isBlank() || apiKey.isBlank() || model.isBlank()) {
            return@withContext TestResult(false, "接口地址、API Key、模型名都得填上才能测")
        }
        try {
            TestResult(true, requestOrThrow(Config(baseUrl.trim(), apiKey.trim(), model.trim()), sample))
        } catch (e: Exception) {
            TestResult(false, friendlyError(e))
        }
    }

    /** 发一次 /chat/completions：成功返回译文；失败抛出「带中文原因」的异常，好让测试按钮说清楚哪一步错了。 */
    private fun requestOrThrow(cfg: Config, text: String): String {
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
            val code = conn.responseCode
            if (code !in 200..299) {
                val detail = runCatching {
                    conn.errorStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                }.getOrNull()
                throw IllegalStateException("接口返回 HTTP $code${errorDetail(detail)}")
            }
            val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            JSONObject(raw)
                .optJSONArray("choices")
                ?.optJSONObject(0)
                ?.optJSONObject("message")
                ?.optString("content")
                ?.trim()
                ?.takeIf { it.isNotBlank() }
                ?: throw IllegalStateException("接口没返回译文（多半是模型名写错，或该模型没开通）")
        } finally {
            conn.disconnect()
        }
    }

    /** 从接口的错误响应里抠出最有用的那句话，拼在 HTTP 码后面，方便定位问题。 */
    private fun errorDetail(body: String?): String {
        if (body.isNullOrBlank()) return ""
        val msg = runCatching { JSONObject(body).optJSONObject("error")?.optString("message") }.getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: runCatching { JSONObject(body).optString("message") }.getOrNull()?.takeIf { it.isNotBlank() }
            ?: body
        return "：" + msg.trim().take(120)
    }

    /** 把网络异常翻译成用户看得懂的话。 */
    private fun friendlyError(e: Exception): String = when (e) {
        is UnknownHostException -> "连不上这个接口地址（域名解析失败），检查地址有没有写错、手机能不能上网"
        is SocketTimeoutException -> "连接超时：网络太慢，或接口地址不对"
        is ConnectException -> "连接被拒绝：接口地址可能写错了"
        else -> e.message ?: e.javaClass.simpleName
    }

    private const val SYSTEM_PROMPT =
        "你是日译中翻译引擎。把用户给出的日文翻译成自然、地道、口语化的简体中文，" +
            "保持原意与语气，人名和专有名词照译。只输出译文本身，" +
            "不要解释、不要加引号、不要注音、不要输出原文。"
}
