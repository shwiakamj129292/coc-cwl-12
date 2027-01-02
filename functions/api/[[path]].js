const ADMIN_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
// PBKDF2-HMAC-SHA256 迭代次数。
// Cloudflare Workers 免费版单请求 CPU 预算只有 10ms，而 210000 次迭代需要约 80ms，
// 会在「初始化密码 / 登录 / 修改密码」时超出预算被运行时终止，前端只能看到 500
// 「服务器内部错误」——这正是之前无论怎么设密码都登不进、改密码必报错的根因。
// 这里改为 10000 次（实测约 4ms，安全地落在免费版预算内）。
// 付费版（CPU 上限 30s）可通过环境变量 PASSWORD_HASH_ITERATIONS 提高强度。
const PASSWORD_HASH_ITERATIONS = 10000;
const MIN_PASSWORD_HASH_ITERATIONS = 1000;
const MAX_PASSWORD_HASH_ITERATIONS = 1000000;
const MAX_BODY = 64 * 1024;
const MAX_SUBS_PER_CLAN = 30;
// 正选人数不再写死 15/30：管理员可自定义，最高允许到该值（等同于「不设上限」）。
const MAX_CLAN_CAPACITY = 999999;
const ADMIN_LOG_TOKEN = "#ADMIN";
// 登入记录保留 180 天，超出后由维护任务清理，避免该表无界增长。
const LOGIN_RECORD_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
const LOGIN_RECORD_MAX_ROWS = 1000;
const FONT_SCALE_VALUES = new Set(["0.9", "1", "1.1", "1.25", "1.5"]);
// 全站文案自定义：管理员可改写页面上任意文字（键值对），让站点可被改造成任意用途。
// 限制条目数与单条长度，避免被写入超大数据。
const MAX_TEXT_ENTRIES = 400;
const MAX_TEXT_VALUE = 500;
// 时区（自定义页面 / 站点可各设一份 IANA 时区名，如 Asia/Kuala_Lumpur）：留空表示跟随上层。
const MAX_TIMEZONE = 64;
// 页面功能模块开关：league=联赛报名倒计时，war=部落战可开时间。默认关闭，由页面管理者按页开启。
const MODULE_KEYS = new Set(["league", "war", "library"]);
// 自定义页面：主界面之外可无限新增页面（不设数量上限），每页可设为「公开」或「仅管理员」。
// 页内可选开启“数据填报表”，用于外人报名、填报表、记录游玩状态等。
const MAX_PAGE_TITLE = 60;
// 主页面导航名称上限。
const MAX_NAV_LABEL = 16;
const MAX_PAGE_ICON = 40;
const MAX_PAGE_CONTENT = 20000;
const MAX_PAGE_FIELDS = 20;
const MAX_FIELD_LABEL = 40;
const MAX_FIELD_VALUE = 500;
const MAX_FIELD_OPTIONS = 30;
// 每个页面自带的段位选项上限（管理者可管理自己页面的段位）。
const MAX_RANK_OPTIONS = 60;
// 每个页面自带的「本数」选项上限（管理者可管理自己页面的本数，如新增 20本）。
// 每个自定义页面各自一份，互不影响，也不影响主界面的固定本数。
const MAX_TH_OPTIONS = 60;
const MAX_TH_LABEL = 20;
const MAX_PAGE_ITEMS = 2000;
const PAGE_ACCESS = new Set(["public", "admin"]);
// 自定义填报表支持的字段类型：文本 / 数字 / 日期 / 勾选 / 单选 / 下拉 / 多选 / 邮箱 / 网址。
const PAGE_FIELD_TYPES = new Set(["text", "textarea", "number", "select", "date", "time", "checkbox", "radio", "multiselect", "email", "url"]);
// 需要「选项」才算有效的字段类型（下拉 / 单选 / 多选）：没有选项时回落为单行文本。
const PAGE_OPTION_FIELD_TYPES = new Set(["select", "radio", "multiselect"]);
// 页面访问密码：可选开启，用于让页面所有者（管理员或被分配的管理者）限制他人访问。
const PAGE_PASSWORD_MIN = 4;
const PAGE_PASSWORD_MAX = 64;
// 解锁令牌有效期 7 天，过期需重新输入页面访问密码。
const PAGE_UNLOCK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// 自助建页：任何人可为自己创建一个页面，并自动获得该页面的管理者账号（用户名 + 密码）。
// 只做「IP 限流」防刷，不设页面数 / 管理者数上限。
const SELF_SERVE_RATE_LIMIT = 3;
const SELF_SERVE_RATE_WINDOW_MS = 24 * 60 * 60 * 1000;
// settings 键：管理员可一键关闭自助建页（值为 '0' 时关闭，其余或缺省视为开启）。
const SELF_SERVE_SETTING_KEY = "selfServeEnabled";
// 管理者：管理员创建、可登入，但权限受限于被授权的页面与操作。
// 用户名由系统随机生成（管理者可自行修改），密码由管理员设置（管理者可自行修改）。
const MAX_MANAGER_NAME = 24;
const MANAGER_PASSWORD_MIN = 6;
const MANAGER_PASSWORD_MAX = 128;
const MANAGER_TAG_PREFIX = "#MGR-";
// 内置「管理员」：管理员可在「管理者管理」里看到它、调整它的权限勾选，
// 但它固定拥有「全部页面（含以后新增的页面）」的管理权，且不可删除 / 封禁。
const SUPER_MANAGER_ID = "mgr_super";
const SUPER_MANAGER_NAME = "管理员";
const SUPER_MANAGER_TAG = "#MGR-SUPER";
// ⚠️ 约定（改动前必读）：凡对用户可见的文案、审计日志 operator、错误提示，以及本仓库文档，
// 一律只使用中性称呼「管理员」，不得出现任何内部角色 / 权限层级的区分用词。
// 新增或修改功能时请遵守此约定，避免把内部权限结构暴露给访客。参见 index.html 同名约定注释。
// 页面绑定里的通配符：出现在 page_ids 中即表示「全部页面」。
const ALL_PAGES_WILDCARD = "*";
// 可用权限：查看被授权页面数据 / 增删改这些页面的数据 / 代他人报名 / 管理主界面部落。
// 基础默认打勾：查看 + 增删改页面数据（其余由管理员按需勾选）。
const MANAGER_PERMISSIONS = new Set(["view", "manage_items", "submit", "manage_clans", "manage_ranks"]);
const DEFAULT_MANAGER_PERMISSIONS = ["view", "manage_items"];
// 微信批量导入写入的报名归属该标记：没有任何设备令牌能认领，
// 因此只能由管理员维护（与系统预置名单一致）。
const IMPORT_OWNER_TOKEN = "#SYS_PRESET";
const ALLOWED_TH = new Set(["", "19本", "18本", "17本", "16本", "15本及以下"]);
// 新建自定义页面时，默认把主界面的固定本数选项复制一份给该页面使用（各页之后可独立增删）。
const DEFAULT_PAGE_TH_OPTIONS = [...ALLOWED_TH].filter(Boolean);
// 主页面在「部落归属」中的保留页面 id：主页面不在 custom_pages 中，单独用一个常量标识，
// 使部落（clans）/ 报名（entries）可以像自定义页面一样按页面隔离。
const MAIN_PAGE_ID = "main";
// 工作记录：一个保留 id 的内置自定义页面。用于记录每天出发 / 回家时间、当日收入与油费保养等花费，
// 前端据此展示「每月工时与收入」汇总。它复用自定义页面的全部能力（公开 / 隐藏 / 页面密码 / 管理者分配），
// 因此「跟普通页面一样可以设置隐藏」天然成立。字段固定，由 /api/worklog/ensure 一键创建。
const WORKLOG_PAGE_ID = "worklog";
const WORKLOG_FIELDS = [
  { key: "date", label: "日期", type: "date" },
  { key: "start", label: "早班出发", type: "time" },
  { key: "end", label: "早班回家", type: "time" },
  { key: "start2", label: "晚班出发（可选）", type: "time" },
  { key: "end2", label: "晚班回家（可选）", type: "time" },
  { key: "income", label: "当日收入 (RM)", type: "number" },
  { key: "fuel", label: "油费 (RM)", type: "number" },
  { key: "upkeep", label: "保养 / 维修 (RM)", type: "number" },
  { key: "other", label: "其他花费 (RM)", type: "number" },
  { key: "note", label: "备注", type: "text" }
];
// 工作记录页附带的「财务 / 健康」数据（手动开销、固定开销、储蓄目标、存款债务、大件目标、身体档案、
// 睡眠、月度目标）。这些数据原先只存在浏览器本机、按设备令牌隔离，换设备 / 清缓存即丢失（例如
// 「后来补录的油费」）。现改为随页面存在服务端（D1），任何登录同一账号的设备看到同一份，杜绝丢失。
const WORKLOG_DATA_KINDS = {
  "expenses": "手动开销",
  "fixed": "每月固定开销",
  "savings-goal": "储蓄目标",
  "finance": "之前存款 / 债务",
  "purchases": "大件购买目标",
  "body": "身体档案",
  "sleep": "睡眠记录",
  "target": "月度目标"
};
// 各数组类数据的条数上限（与前端保持一致），并限制单个 kind 序列化后的体积。
const WORKLOG_DATA_LIMITS = { expenses: 3000, fixed: 500, purchases: 500, sleep: 1000 };
function sanitizeWorklogData(kind, value) {
  let v = value == null ? null : value;
  if (Array.isArray(v) && WORKLOG_DATA_LIMITS[kind]) v = v.slice(-WORKLOG_DATA_LIMITS[kind]);
  let serialized;
  try { serialized = JSON.stringify(v); } catch (error) { return null; }
  if (serialized == null || serialized.length > 200000) return null;
  return serialized;
}
// 欠钱记录：另一个保留 id 的内置自定义页面，用于记「谁欠我多少钱」与「谁的钱放在我这里」。
// 复用自定义页面的全部能力（公开 / 隐藏 / 页面密码 / 管理者分配），字段固定，由 /api/debtlog/ensure 一键创建。
const DEBTLOG_PAGE_ID = "debtlog";
const DEBTLOG_KIND_OWE = "他欠我钱";
const DEBTLOG_KIND_HOLD = "他放我这的钱";
const DEBTLOG_FIELDS = [
  { key: "person", label: "姓名", type: "text" },
  { key: "kind", label: "类型", type: "select", options: [DEBTLOG_KIND_OWE, DEBTLOG_KIND_HOLD] },
  { key: "amount", label: "金额 (RM)", type: "number" },
  { key: "reason", label: "原因", type: "text" },
  { key: "date", label: "日期", type: "date" },
  { key: "settled", label: "已结清", type: "checkbox" }
];
const VALID_COLORS = new Set([
  "rose", "orange", "amber", "emerald", "cyan",
  "sky", "indigo", "purple", "pink", "slate"
]);

// ---------------------------------------------------------------------------
// 存储容量治理
// 容量基准以「服务器（Cloudflare D1）实际额度」为准：免费单库 500MB，付费可调。
// 可用环境变量 STORAGE_LIMIT_BYTES 覆盖，或由管理端「存储容量」面板写入 settings。
// ---------------------------------------------------------------------------
const DEFAULT_STORAGE_LIMIT_BYTES = 500 * 1024 * 1024; // 服务器默认额度：500 MB
const STORAGE_PRUNE_TRIGGER = 0.5;  // 使用率超过 50% 才触发清理
const STORAGE_PRUNE_TARGET = 0.45;  // 清理到 45% 即停（留滞回，避免反复抖动、删太狠）
const RECORD_PROTECT_MS = 90 * 24 * 60 * 60 * 1000; // 3 个月内的记录永不删除
// 每行/每表的基础开销（SQLite 行头、索引、页对齐等，用于估算，偏保守）
const ENTRY_ROW_BYTES = 96;
const LOG_ROW_BYTES = 128;
const ARCHIVE_ROW_BYTES = 160;
const DEVICE_ROW_BYTES = 64;
const SESSION_ROW_BYTES = 72;
const LOGIN_ROW_BYTES = 64;
const LOGIN_RECORD_ROW_BYTES = 128;
const RATE_ROW_BYTES = 64;
const CLAN_ROW_BYTES = 128;
const SETTINGS_ROW_BYTES = 64;
const BASE_DB_BYTES = 64 * 1024;

// 写操作 IP 级限速（防刷）。数值取得比较宽松，避免影响正常群友报名。
const SIGNUP_RATE_LIMIT = 30;
const SIGNUP_RATE_WINDOW_MS = 10 * 60 * 1000;
const DEVICE_RATE_LIMIT = 30;
const DEVICE_RATE_WINDOW_MS = 10 * 60 * 1000;
// 访客每次打开页面都会上报一次访问（/api/visit），阈值放宽以免正常刷新被限流。
const VISIT_RATE_LIMIT = 60;
const VISIT_RATE_WINDOW_MS = 10 * 60 * 1000;
// 设备上报（/api/report/sync）：一台设备一次上报整库，阈值放宽即可。
const REPORT_SYNC_RATE_LIMIT = 120;
const REPORT_SYNC_RATE_WINDOW_MS = 60 * 1000;
// 天气 / 空气质量代理（/api/weather）：由服务端代取 Open-Meteo（免费、无需 key），
// 避免页面 CSP 的 connect-src 限制与跨域问题。窗口内放宽即可。
const WEATHER_RATE_LIMIT = 60;
const WEATHER_RATE_WINDOW_MS = 60 * 1000;
// 天气预报与空气质量的默认城市坐标（马来西亚诗巫 Sibu）：用于缺省参数兜底。
const WEATHER_DEFAULT_LAT = 2.2877;
const WEATHER_DEFAULT_LON = 111.8304;
// 上报体上限：游戏库可能较大，单独放宽（普通写操作仍受 MAX_BODY 限制）。
const MAX_REPORT_BODY = 1024 * 1024;
const MAX_REPORT_GAMES = 5000;
// 游戏库人工标注：多标签 + 备注 + 评价 + 评分（0-10，0=未评分）。
// 一条游戏可同时打多个标签（如「已通关」+「已卸载」），标签存进 report_games.tags（逗号分隔）。
const REPORT_GAME_TAGS = new Set(["playing", "cleared", "uninstalled", "deleted"]);
const MAX_REPORT_TAGS = 20;
const MAX_REPORT_NOTE = 300;
const MAX_REPORT_REVIEW = 2000;
// 封面图代理白名单：只允许抓取这些已知图床（VNDB / Bangumi / Steam / 未萌 NextMoe），
// 避免变成任意 URL 的开放代理。
const REPORT_COVER_HOSTS = new Set([
  "t.vndb.org",
  "lain.bgm.tv", "img.bgm.tv", "bgm.tv", "api.bgm.tv",
  "image.kungal.iloveren.link", "image.kungal.com", "img.kungal.com",
  "shared.akamai.steamstatic.com", "cdn.akamai.steamstatic.com",
  "cdn.cloudflare.steamstatic.com", "shared.fastly.steamstatic.com"
]);
// 网站端封面搜索来源：
//  - nextmoe：未萌（聚合站，一次查询对齐 VNDB / Bangumi / Steam / DLsite / 批评空间 六源，匿名可用）
//  - vndb / bangumi / steam：单源兜底
// Hikarinagi 无公开搜索接口，故不支持。
const COVER_SEARCH_SOURCES = new Set(["nextmoe", "vndb", "bangumi", "steam"]);
const COVER_SEARCH_LIMIT = 12;
const COVER_SEARCH_TIMEOUT_MS = 9000;
// 自动补全封面：一次请求最多处理多少条「还没封面」的游戏（每条约 4 个子请求，受 Workers 子请求上限约束）。
const COVER_AUTOFILL_MAX = 12;
// 候选与游戏名的相似度门槛：低于此值视为没搜到（宁可留空，也不放上不相干的封面）。
const COVER_MATCH_MIN = 0.5;
// 相似度相同时的来源优先级（越靠后越次）。
const COVER_SOURCE_RANK = { nextmoe: 3, bangumi: 2, vndb: 1, steam: 0 };
// 网站端「手动添加」的游戏挂在每页一个虚拟设备下（id = manual:<pageId>）。
// 虚拟设备的令牌不符合上报令牌格式，永远不会被上报同步覆盖，也不会出现在设备列表里。
const MANUAL_DEVICE_PREFIX = "manual:";

// 异常大数据使用告警阈值（用于通知管理员）
const ALERT_ENTRIES_24H = 200;   // 24 小时内新增报名超过该值 → 疑似异常刷量
const ALERT_LOGS_24H = 2000;     // 24 小时内新增日志超过该值 → 疑似异常刷量
const ALERT_LOG_ROWS = 20000;    // 日志总条数超过该值 → 增长较快提醒

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// 展示用时间统一按马来西亚时区（UTC+8）格式化。
// Cloudflare Workers 运行时默认时区是 UTC，若不显式指定 timeZone，
// 会按 UTC 输出，导致显示的时间比马来西亚时间慢 8 小时。
const DISPLAY_TIME_ZONE = "Asia/Kuala_Lumpur";
function formatDateTime(ms) {
  return new Date(ms).toLocaleString("zh-CN", { hour12: false, timeZone: DISPLAY_TIME_ZONE });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Strict-Transport-Security": "max-age=31536000",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Cross-Origin-Resource-Policy": "same-origin"
    }
  });
}

function stmt(db, sql, ...values) {
  return db.prepare(sql).bind(...values);
}

async function first(db, sql, ...values) {
  return stmt(db, sql, ...values).first();
}

async function all(db, sql, ...values) {
  const result = await stmt(db, sql, ...values).all();
  return result.results || [];
}

async function batch(db, statements) {
  return db.batch(statements);
}

async function readJson(request, maxBytes = MAX_BODY) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) throw new HttpError(413, "body too large");
  if (!request.body) return {};

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "body too large");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "invalid json");
  }

  if (!size) return {};
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("JSON body must be an object");
    }
    return value;
  } catch {
    throw new HttpError(400, "invalid json");
  }
}

function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function deviceToken(request) {
  const value = request.headers.get("x-device-token") || "";
  return /^#U-[A-Z0-9]{4,32}$/.test(value) ? value : null;
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0].trim()
    || "unknown";
}

// 天气 / 空气质量代理：聚合 Open-Meteo 的预报接口与空气质量接口（均免费、无需 API key）。
// 页面 CSP 的 connect-src 只放行本站，且跨域直连第三方也不稳，因此统一由服务端代取。
// 上游失败时返回 502，前端会退化为「仅按时间规则」的提醒。
async function fetchWeatherBundle(lat, lon) {
  const tz = "Asia/Kuala_Lumpur";
  const latStr = lat.toFixed(4);
  const lonStr = lon.toFixed(4);
  const forecastUrl = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${latStr}&longitude=${lonStr}`
    + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m"
    + "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,sunrise,sunset"
    + `&timezone=${encodeURIComponent(tz)}&forecast_days=4`;
  const airUrl = "https://air-quality-api.open-meteo.com/v1/air-quality"
    + `?latitude=${latStr}&longitude=${lonStr}`
    + "&current=pm10,pm2_5,us_aqi,european_aqi"
    + `&timezone=${encodeURIComponent(tz)}`;
  // cf.cacheTtl 让 Cloudflare 边缘缓存 10 分钟，减少对上游的重复请求（本地 Node 会忽略该字段）。
  const opts = { cf: { cacheTtl: 600, cacheEverything: true } };
  const [fcRes, aqRes] = await Promise.all([
    fetch(forecastUrl, opts),
    fetch(airUrl, opts).catch(() => null)
  ]);
  if (!fcRes || !fcRes.ok) throw new HttpError(502, "无法获取天气数据");
  const fc = await fcRes.json();
  let air = null;
  if (aqRes && aqRes.ok) {
    try { air = (await aqRes.json()).current || null; } catch { air = null; }
  }
  return {
    ok: true,
    latitude: fc.latitude,
    longitude: fc.longitude,
    timezone: fc.timezone,
    current: fc.current || null,
    current_units: fc.current_units || null,
    daily: fc.daily || null,
    daily_units: fc.daily_units || null,
    air,
    fetchedAt: Date.now()
  };
}

// 通用 IP 级滑动窗口限速，返回 { exceeded, count, limit }。
// 失败时「放行」（fail-open）：例如 0002 迁移尚未执行、rate_limits 表不存在时，
// 宁可暂时不拦，也不能让正常群友报名失败。
async function checkRateLimit(db, request, scope, limit, windowMs) {
  try {
    return await rateLimitDecision(db, request, scope, limit, windowMs);
  } catch (error) {
    console.warn("rate limit unavailable, allowing request:", error && error.message);
    return { exceeded: false, count: 0, limit };
  }
}

async function rateLimitDecision(db, request, scope, limit, windowMs) {
  const ip = clientIp(request);
  const now = Date.now();
  const row = await first(
    db,
    `INSERT INTO rate_limits(scope, ip, window_start, count) VALUES(?, ?, ?, 1)
     ON CONFLICT(scope, ip) DO UPDATE SET
       window_start = CASE WHEN rate_limits.window_start <= ? THEN excluded.window_start ELSE rate_limits.window_start END,
       count = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.count + 1 END
     RETURNING count AS count`,
    scope, ip, now, now - windowMs, now - windowMs
  );
  const count = num(row && row.count);
  // 仅在窗口重置（count === 1）时做一次过期清理，避免每次请求都产生写入。
  if (count <= 1) {
    await stmt(db, "DELETE FROM rate_limits WHERE window_start <= ?", now - 24 * 60 * 60 * 1000).run();
  }
  return { exceeded: count > limit, count, limit };
}

// 登记一个由服务端签发的设备令牌。
async function registerDeviceToken(db, token) {
  const now = Date.now();
  await stmt(
    db,
    "INSERT INTO device_tokens(token, created_at, last_seen) VALUES(?, ?, ?) " +
      "ON CONFLICT(token) DO UPDATE SET last_seen = excluded.last_seen",
    token, now, now
  ).run();
}

// 自愈建表：线上 D1 若尚未执行 migrations（例如 0004 未跑），
// 首次请求时自动补建缺失的表，避免「登入记录」等新功能因缺表而静默失效。
// 只建表、不写种子数据（种子的 0001 仍需按 README 手动执行）；每个 isolate 只跑一次。
const schemaEnsuredDbs = new WeakSet();
const SCHEMA_DDL = [
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS clans (id TEXT PRIMARY KEY, page_id TEXT NOT NULL DEFAULT 'main', sort INTEGER NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL, rank TEXT NOT NULL, category TEXT NOT NULL, capacity INTEGER NOT NULL, time TEXT NOT NULL, requirement TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, clan_id TEXT NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, owner_token TEXT NOT NULL, created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_entries_clan ON entries(clan_id, role, created_at)",
  "CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER NOT NULL, type TEXT NOT NULL, clan TEXT NOT NULL, details TEXT NOT NULL, operator TEXT NOT NULL, token TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS device_tokens (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS archives (id INTEGER PRIMARY KEY AUTOINCREMENT, period TEXT NOT NULL, created_at INTEGER NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS rate_limits (scope TEXT NOT NULL, ip TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (scope, ip))",
  "CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start)",
  "CREATE TABLE IF NOT EXISTS login_records (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER NOT NULL, kind TEXT NOT NULL, success INTEGER NOT NULL, ip TEXT NOT NULL, user_agent TEXT NOT NULL, detail TEXT NOT NULL, token TEXT NOT NULL DEFAULT '')",
  "CREATE INDEX IF NOT EXISTS idx_login_records_time ON login_records(time)",
  "CREATE TABLE IF NOT EXISTS custom_pages (id TEXT PRIMARY KEY, sort INTEGER NOT NULL, title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', access TEXT NOT NULL DEFAULT 'public', content TEXT NOT NULL DEFAULT '', form_enabled INTEGER NOT NULL DEFAULT 0, fields TEXT NOT NULL DEFAULT '[]', submit_access TEXT NOT NULL DEFAULT 'public', page_password_enabled INTEGER NOT NULL DEFAULT 0, page_password_hash TEXT NOT NULL DEFAULT '', rank_options TEXT NOT NULL DEFAULT '[]', th_options TEXT NOT NULL DEFAULT '[]', font_family TEXT NOT NULL DEFAULT '', font_scale TEXT NOT NULL DEFAULT '', texts TEXT NOT NULL DEFAULT '{}', timezone TEXT NOT NULL DEFAULT '', modules TEXT NOT NULL DEFAULT '{}', worklayout TEXT NOT NULL DEFAULT '{}', takeover INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS page_items (id TEXT PRIMARY KEY, page_id TEXT NOT NULL, data TEXT NOT NULL, owner_token TEXT NOT NULL, created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_page_items_page ON page_items(page_id, created_at)",
  // 工作记录附带数据（0022）：手动开销 / 固定开销 / 储蓄目标 / 存款债务等，按页面存服务端，跨设备可见。
  "CREATE TABLE IF NOT EXISTS worklog_data (page_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(page_id, kind))",
  // 管理者：由管理员创建、可登入，但权限受限于被分配的页面与操作。
  // disabled=1 表示已被管理员封禁：无法登入，已有会话也会立即失效。
  "CREATE TABLE IF NOT EXISTS managers (id TEXT PRIMARY KEY, name TEXT NOT NULL, password_hash TEXT NOT NULL, password_enc TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL DEFAULT '', permissions TEXT NOT NULL DEFAULT '[]', page_ids TEXT NOT NULL DEFAULT '[]', disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_managers_name ON managers(name)",
  "CREATE TABLE IF NOT EXISTS manager_sessions (token TEXT PRIMARY KEY, manager_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
  // 设备上报（0014）：把多台设备的游戏库汇总到本站。page_id = 该设备游戏库归属的自定义页面。
  "CREATE TABLE IF NOT EXISTS report_devices (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', token TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, page_id TEXT NOT NULL DEFAULT 'main', created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL DEFAULT 0, last_sync_at INTEGER NOT NULL DEFAULT 0)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_report_devices_token ON report_devices(token)",
  // tags/note/review/rating 为人工标注（网页上填），上报同步不会覆盖它们。
  "CREATE TABLE IF NOT EXISTS report_games (id TEXT PRIMARY KEY, device_id TEXT NOT NULL, game_key TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', engine TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', installed INTEGER NOT NULL DEFAULT 1, cover_url TEXT NOT NULL DEFAULT '', cover_override TEXT NOT NULL DEFAULT '', cover_auto TEXT NOT NULL DEFAULT '', playtime_ms INTEGER NOT NULL DEFAULT 0, last_played_at INTEGER NOT NULL DEFAULT 0, tags TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', review TEXT NOT NULL DEFAULT '', rating INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, first_seen_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_report_games_device_key ON report_games(device_id, game_key)",
  "CREATE INDEX IF NOT EXISTS idx_report_games_device ON report_games(device_id, installed)",
  "CREATE TABLE IF NOT EXISTS report_events (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER NOT NULL, device_id TEXT NOT NULL, game_key TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', type TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '')",
  "CREATE INDEX IF NOT EXISTS idx_report_events_time ON report_events(time)",
  "CREATE INDEX IF NOT EXISTS idx_report_events_device ON report_events(device_id, time)"
];
async function ensureSchema(db) {
  if (!db || schemaEnsuredDbs.has(db)) return;
  try {
    await db.batch(SCHEMA_DDL.map(sql => db.prepare(sql)));
  } catch (error) {
    // 建表失败（如瞬时错误）时不标记为已完成，下次请求会重试。
    // 避免「一次失败后永久跳过」导致限流 / 令牌校验静默降级放行。
    console.warn("ensureSchema failed, will retry next request:", error && error.message);
    return;
  }
  schemaEnsuredDbs.add(db); // 仅在成功后标记（每个 isolate 成功执行一次）
  // 旧版 0004 建的 login_records 没有 token 列，补一列用于按设备令牌绑定身份。
  // 列已存在 / 表不可用时抛错，忽略即可。
  try {
    await stmt(db, "ALTER TABLE login_records ADD COLUMN token TEXT NOT NULL DEFAULT ''").run();
  } catch (error) { /* 忽略：列已存在 */ }
  // 页面访问密码（0007）、管理者封禁列（0007）、页面段位（0008）、页面本数（0009）、
  // 部落归属页面（0010）：旧库补列，列已存在时忽略。
  const columnMigrations = [
    "ALTER TABLE custom_pages ADD COLUMN page_password_enabled INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE custom_pages ADD COLUMN page_password_hash TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE custom_pages ADD COLUMN rank_options TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE custom_pages ADD COLUMN th_options TEXT NOT NULL DEFAULT '[]'",
    // 页面副标题（顶部大标题下的小字说明）：各页独立，旧库补列。
    "ALTER TABLE custom_pages ADD COLUMN subtitle TEXT NOT NULL DEFAULT ''",
    // 本页字体（0011）：各页可自定义字体栈与字号；留空表示跟随全站字体设置。
    "ALTER TABLE custom_pages ADD COLUMN font_family TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE custom_pages ADD COLUMN font_scale TEXT NOT NULL DEFAULT ''",
    // 本页文案（0012）：各页可自定义术语 / 文字（键 -> 文本）；未覆盖的键回落全站与默认文案。
    "ALTER TABLE custom_pages ADD COLUMN texts TEXT NOT NULL DEFAULT '{}'",
    // 本页时区（0013）：留空表示跟随站点时区，管理员可把本页设为自己国家地区时间。
    "ALTER TABLE custom_pages ADD COLUMN timezone TEXT NOT NULL DEFAULT ''",
    // 本页功能模块（0013）：联赛报名倒计时 / 部落战可开时间，默认关闭。
    "ALTER TABLE custom_pages ADD COLUMN modules TEXT NOT NULL DEFAULT '{}'",
    // 管理员接管本页（0020）：由管理员直接管理该页、无需访问密码；旧库补列。
    "ALTER TABLE custom_pages ADD COLUMN takeover INTEGER NOT NULL DEFAULT 0",
    // 本页工作布局（0020）：本页显示哪些工作模块 + 本页自定义提醒，随云端同步。
    "ALTER TABLE custom_pages ADD COLUMN worklayout TEXT NOT NULL DEFAULT '{}'",
    // 本页自定义模块（0021）：通用自定义模块（待办/打卡/表单/笔记/链接/表格），随云端同步。
    "ALTER TABLE custom_pages ADD COLUMN blocks TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE managers ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE clans ADD COLUMN page_id TEXT NOT NULL DEFAULT 'main'",
    "CREATE INDEX IF NOT EXISTS idx_clans_page ON clans(page_id, sort)",
    // 设备上报（0015）：设备游戏库归属页面 + 每条游戏的人工标注（备注 / 评价 / 评分 / 标签）。
    "ALTER TABLE report_devices ADD COLUMN page_id TEXT NOT NULL DEFAULT 'main'",
    "ALTER TABLE report_games ADD COLUMN note TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE report_games ADD COLUMN review TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE report_games ADD COLUMN rating INTEGER NOT NULL DEFAULT 0",
    // 多标签（0018）：一条游戏可同时打多个标签（如「已通关」+「已卸载」），逗号分隔。
    // 取代旧版单值 status 列。
    "ALTER TABLE report_games ADD COLUMN tags TEXT NOT NULL DEFAULT ''",
    // 自动补全封面（0019）：网站自动搜到的封面，优先级最低（手机上报封面 > 自动封面）。
    "ALTER TABLE report_games ADD COLUMN cover_auto TEXT NOT NULL DEFAULT ''",
    // 移除（隐藏）扫描错误的条目（0016）：上报同步不覆盖隐藏标记，移除后不会又被加回来。
    "ALTER TABLE report_games ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0",
    // 手动指定的封面（0017）：网页上挑的封面写在这里，上报同步只改 cover_url、不碰这一列，
    // 因此「已有封面不会被同步覆盖，除非手动改」。置空即恢复用上报的封面。
    "ALTER TABLE report_games ADD COLUMN cover_override TEXT NOT NULL DEFAULT ''",
    // 审计日志完整数据（0023）：每条操作同时记录「完整数据 JSON」，日后可据此找回 / 核对数据。
    "ALTER TABLE logs ADD COLUMN payload TEXT NOT NULL DEFAULT ''"
  ];
  for (const sql of columnMigrations) {
    try { await stmt(db, sql).run(); } catch (error) { /* 忽略：列已存在 / 表不存在 */ }
  }
  // 0018：把旧版单值 status 迁成多标签 tags（一条游戏可打多个标签）。
  // 只在 tags 为空、且旧 status 有值时迁一次，迁完把 status 清空，避免重复执行。
  try {
    await stmt(db, "UPDATE report_games SET tags = status, status = '' WHERE tags = '' AND status <> ''").run();
  } catch (error) { /* 忽略：旧库无 status 列 / 表不存在 */ }
  // 内置「管理员」：确保它存在且固定拥有全部页面管理权（幂等）。
  await ensureSuperManager(db);
}

// 写入一条登入记录（管理员登录 / 访客访问）。
// token 记录设备令牌，用于把「谁登入」与「谁报名 / 改了什么」绑定起来。
// 任何失败都不影响主流程：迁移未执行、表不存在时静默跳过。
async function recordLoginRecord(db, request, { kind, success = 1, detail = "", token = "" }) {
  const values = [
    Date.now(),
    kind,
    success ? 1 : 0,
    clientIp(request),
    String(request.headers.get("user-agent") || "").slice(0, 300),
    String(detail || "").slice(0, 300),
    String(token || "").slice(0, 64)
  ];
  try {
    await stmt(
      db,
      "INSERT INTO login_records(time, kind, success, ip, user_agent, detail, token) VALUES(?, ?, ?, ?, ?, ?, ?)",
      ...values
    ).run();
  } catch (error) {
    // 极老的表可能没有 token 列：退回写 6 列，保证记录不丢。
    try {
      await stmt(
        db,
        "INSERT INTO login_records(time, kind, success, ip, user_agent, detail) VALUES(?, ?, ?, ?, ?, ?)",
        ...values.slice(0, 6)
      ).run();
    } catch (error2) {
      console.warn("login_records unavailable, skipping record:", error2 && error2.message);
    }
  }
}

// 校验设备令牌是否由本服务端签发过：
//  1) 命中 device_tokens 登记表 → 通过；
//  2) 兼容迁移前签发、尚未登记但已绑定过报名记录的老令牌 → 通过并补登记；
//  3) 未登记且未绑定历史报名的令牌 → 拒绝，避免任意自造令牌通过校验。
// 若 0002 迁移尚未执行（表不存在），则优雅退回为「仅格式校验」；
// 因此部署时仍必须执行迁移，才能启用完整令牌校验。
async function validDeviceToken(db, request) {
  const token = deviceToken(request);
  if (!token) return null;
  try {
    const known = await first(db, "SELECT token FROM device_tokens WHERE token = ?", token);
    if (known) {
      await stmt(db, "UPDATE device_tokens SET last_seen = ? WHERE token = ?", Date.now(), token).run();
      return token;
    }
    const legacy = await first(db, "SELECT id FROM entries WHERE owner_token = ? LIMIT 1", token);
    if (legacy) {
      await registerDeviceToken(db, token);
      return token;
    }
    return null;
  } catch (error) {
    console.warn("device_tokens unavailable, falling back to format-only check:", error && error.message);
    return token;
  }
}

// ---------------------------------------------------------------------------
// 设备上报：把多台手机 / 平板的游戏库（游戏名、引擎、封面、安装状态、游玩时长）
// 汇总到本站。每台设备配一个上报令牌（#R- 开头），随请求头 x-report-token 提交；
// 客户端每次提交「整库快照」，服务端与上次对比后写入 report_games 与 report_events。
// ---------------------------------------------------------------------------
function reportToken(request) {
  const value = request.headers.get("x-report-token") || "";
  return /^#R-[A-Z0-9]{8,64}$/.test(value) ? value : null;
}

function newReportToken() {
  return `#R-${randomHex(16).toUpperCase()}`;
}

// 截断字符串到指定长度（上报字段一律按上限截断，避免超长数据写入）。
function clipStr(value, max) {
  return String(value == null ? "" : value).slice(0, max);
}

// 解析 / 归一化游戏标签（逗号分隔的字符串 <-> 合法标签数组，去重、限长）。
function parseReportTags(value) {
  const out = [];
  for (const raw of String(value == null ? "" : value).split(",")) {
    const tag = raw.trim();
    if (REPORT_GAME_TAGS.has(tag) && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, MAX_REPORT_TAGS);
}
function normalizeReportTags(list) {
  return parseReportTags((Array.isArray(list) ? list : []).join(","));
}

function mapReportGame(row) {
  return {
    id: row.id,
    deviceId: row.device_id,
    deviceName: row.device_name || "",
    pageId: row.page_id || MAIN_PAGE_ID,
    key: row.game_key,
    title: row.title,
    engine: row.engine,
    source: row.source,
    installed: !!row.installed,
    // 封面优先级：手动挑的 > 手机上报的 > 网站自动补的（同步只改 cover_url，不碰另两列）。
    coverUrl: row.cover_override || row.cover_url || row.cover_auto,
    coverOverridden: !!row.cover_override,
    // 当前展示的是「自动补全」的封面（既没手动、也没手机上报时才可能为真）。
    coverAuto: (!row.cover_override && !row.cover_url) ? (row.cover_auto || "") : "",
    playtimeMs: row.playtime_ms,
    lastPlayedAt: row.last_played_at,
    // 人工标注（网页上维护，上报同步不覆盖）。
    hidden: !!row.hidden,
    tags: parseReportTags(row.tags),
    note: row.note || "",
    review: row.review || "",
    rating: num(row.rating),
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at
  };
}

function mapReportDevice(row) {
  return {
    id: row.id,
    name: row.name,
    token: row.token,
    enabled: !!row.enabled,
    pageId: row.page_id || MAIN_PAGE_ID,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    lastSyncAt: row.last_sync_at,
    gameCount: num(row.game_count),
    installedCount: num(row.installed_count)
  };
}

// 设备上报入库：整库快照 → 与现有记录对比 → 新出现记 installed、消失记 uninstalled。
async function reportSync(db, request) {
  const token = reportToken(request);
  if (!token) return json({ error: "缺少或非法的上报令牌" }, 401);
  const device = await first(db, "SELECT * FROM report_devices WHERE token = ?", token);
  if (!device) return json({ error: "上报令牌无效" }, 401);
  if (!device.enabled) return json({ error: "该设备的上报令牌已被停用" }, 403);

  const body = await readJson(request, MAX_REPORT_BODY);
  const rawGames = Array.isArray(body.games) ? body.games : null;
  if (!rawGames) return json({ error: "games 必须是数组" }, 400);
  if (rawGames.length > MAX_REPORT_GAMES) {
    return json({ error: `单次上报最多 ${MAX_REPORT_GAMES} 个游戏` }, 400);
  }
  // full=true 视为整库快照：快照里没有的旧游戏标记为已消失。默认 true。
  const full = body.full !== false;

  const now = Date.now();
  const incoming = new Map();
  for (const raw of rawGames) {
    if (!raw || typeof raw !== "object") continue;
    const key = clipStr(raw.key, 256);
    if (!key) continue;
    incoming.set(key, {
      key,
      title: clipStr(raw.title, 200),
      engine: clipStr(raw.engine, 64),
      source: clipStr(raw.source, 32),
      installed: raw.installed === false ? 0 : 1,
      coverUrl: clipStr(raw.coverUrl, 500),
      playtimeMs: Math.max(0, Math.floor(num(raw.playtimeMs))),
      lastPlayedAt: Math.max(0, Math.floor(num(raw.lastPlayedAt)))
    });
  }

  const existing = await all(db, "SELECT * FROM report_games WHERE device_id = ?", device.id);
  const existingByKey = new Map(existing.map(row => [row.game_key, row]));

  const statements = [];
  const events = [];
  let added = 0;
  let removed = 0;
  let updated = 0;

  for (const game of incoming.values()) {
    const prev = existingByKey.get(game.key);
    if (!prev) {
      statements.push(stmt(
        db,
        `INSERT INTO report_games(id, device_id, game_key, title, engine, source, installed, cover_url, playtime_ms, last_played_at, first_seen_at, last_seen_at, updated_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `rg_${randomHex(8)}`, device.id, game.key, game.title, game.engine, game.source,
        game.installed, game.coverUrl, game.playtimeMs, game.lastPlayedAt, now, now, now
      ));
      added += 1;
      if (game.installed) events.push({ key: game.key, title: game.title, type: "installed", detail: "首次出现" });
    } else {
      statements.push(stmt(
        db,
        `UPDATE report_games SET title = ?, engine = ?, source = ?, installed = ?, cover_url = ?,
           playtime_ms = ?, last_played_at = ?, last_seen_at = ?, updated_at = ? WHERE id = ?`,
        game.title, game.engine, game.source, game.installed, game.coverUrl,
        game.playtimeMs, game.lastPlayedAt, now, now, prev.id
      ));
      updated += 1;
      if (!prev.installed && game.installed) {
        events.push({ key: game.key, title: game.title, type: "installed", detail: "重新出现" });
      }
    }
  }

  if (full) {
    for (const prev of existing) {
      if (incoming.has(prev.game_key)) continue;
      if (!prev.installed) continue;
      statements.push(stmt(db, "UPDATE report_games SET installed = 0, updated_at = ? WHERE id = ?", now, prev.id));
      events.push({ key: prev.game_key, title: prev.title, type: "uninstalled", detail: "本次快照中已消失" });
      removed += 1;
    }
  }

  for (const ev of events) {
    statements.push(stmt(
      db,
      "INSERT INTO report_events(time, device_id, game_key, title, type, detail) VALUES(?, ?, ?, ?, ?, ?)",
      now, device.id, ev.key, ev.title, ev.type, ev.detail
    ));
  }
  const name = body.deviceName ? clipStr(body.deviceName, 64).trim() : "";
  statements.push(stmt(
    db,
    "UPDATE report_devices SET last_seen_at = ?, last_sync_at = ?, name = CASE WHEN ? = '' THEN name ELSE ? END WHERE id = ?",
    now, now, name, name, device.id
  ));

  if (statements.length) await batch(db, statements);

  return json({
    ok: true,
    device: { id: device.id, name: name || device.name },
    received: incoming.size,
    added,
    removed,
    updated,
    events: events.length
  });
}

async function reportListGames(db, url) {
  const deviceId = url.searchParams.get("device") || "";
  const pageId = url.searchParams.get("page") || "";
  // 按标签筛选：多个标签用逗号分隔，命中其中任意一个即显示（tags 以逗号包裹匹配，避免子串误伤）。
  const tagFilter = normalizeReportTags((url.searchParams.get("tag") || "").split(","));
  const installedOnly = url.searchParams.get("installed") === "1";
  // 默认不显示被「移除（隐藏）」的条目；hidden=1 时只显示被移除的，便于恢复。
  const showHidden = url.searchParams.get("hidden") === "1";
  const q = (url.searchParams.get("q") || "").trim();
  let sql = "SELECT g.*, d.name AS device_name, d.page_id AS page_id FROM report_games g JOIN report_devices d ON d.id = g.device_id WHERE g.hidden = ?";
  const values = [showHidden ? 1 : 0];
  if (deviceId) { sql += " AND g.device_id = ?"; values.push(deviceId); }
  if (pageId) { sql += " AND d.page_id = ?"; values.push(pageId); }
  if (tagFilter.length) {
    sql += " AND (" + tagFilter.map(() => "(',' || g.tags || ',') LIKE ?").join(" OR ") + ")";
    for (const tag of tagFilter) values.push(`%,${tag},%`);
  }
  if (installedOnly) sql += " AND g.installed = 1";
  if (q) { sql += " AND g.title LIKE ?"; values.push(`%${q}%`); }
  sql += " ORDER BY g.installed DESC, g.last_played_at DESC, g.last_seen_at DESC LIMIT 2000";
  const rows = await all(db, sql, ...values);
  return json({ games: rows.map(mapReportGame) });
}

// 人工标注一条游戏（标签 / 备注 / 评价 / 评分）。上报同步不会覆盖这些字段。
async function reportGameUpdate(db, request, gameId) {
  const row = await first(
    db,
    "SELECT g.*, d.page_id AS page_id FROM report_games g JOIN report_devices d ON d.id = g.device_id WHERE g.id = ?",
    gameId
  );
  if (!row) return json({ error: "游戏不存在" }, 404);
  const body = await readJson(request);
  const sets = [];
  const values = [];
  // 改游戏名：仅限「手动添加」的条目（设备上报的游戏名以手机为准，不允许在网站改）。
  if (typeof body.title === "string") {
    if (!String(row.device_id || "").startsWith(MANUAL_DEVICE_PREFIX)) {
      return json({ error: "只有手动添加的游戏才能改名字" }, 400);
    }
    const title = clipStr(body.title, 200).trim();
    if (!title) return json({ error: "游戏名不能为空" }, 400);
    sets.push("title = ?"); values.push(title);
  }
  if (Array.isArray(body.tags)) {
    sets.push("tags = ?"); values.push(normalizeReportTags(body.tags).join(","));
  }
  if (typeof body.note === "string") {
    sets.push("note = ?"); values.push(clipStr(body.note, MAX_REPORT_NOTE));
  }
  if (typeof body.review === "string") {
    sets.push("review = ?"); values.push(clipStr(body.review, MAX_REPORT_REVIEW));
  }
  if (body.rating != null) {
    const rating = Math.max(0, Math.min(10, Math.floor(num(body.rating))));
    sets.push("rating = ?"); values.push(rating);
  }
  // 是否「移除（隐藏）」：隐藏后不再显示，且上报同步也不会把它重新加回来；可再次传 false 恢复。
  if (typeof body.hidden === "boolean") {
    sets.push("hidden = ?"); values.push(body.hidden ? 1 : 0);
  }
  // 手动指定封面（网页上挑的封面）：写入 cover_override。空字符串 = 清除，
  // 连同「自动补全」的封面一并清掉，恢复成「只用手机上报的封面（若也没有则不显示）」。
  // 上报同步只写 cover_url，不会覆盖这两列，所以挑好的封面不会被手机同步冲掉。
  if (typeof body.coverUrl === "string") {
    const cover = clipStr(body.coverUrl, 500).trim();
    if (cover && !/^https:\/\//i.test(cover)) return json({ error: "封面地址必须是 https 链接" }, 400);
    sets.push("cover_override = ?"); values.push(cover);
    if (!cover) { sets.push("cover_auto = ?"); values.push(""); }
  }
  if (!sets.length) return json({ error: "没有可更新的字段" }, 400);
  sets.push("updated_at = ?"); values.push(Date.now());
  values.push(gameId);
  await stmt(db, `UPDATE report_games SET ${sets.join(", ")} WHERE id = ?`, ...values).run();
  return json({ ok: true, gameId, pageId: row.page_id || MAIN_PAGE_ID });
}

// 移除一条「扫描错误 / 不是游戏」的条目：软删除（hidden=1）。
// 不物理删除，是因为整库上报会重新写入——隐藏标记不会被同步覆盖，所以移除后不会又冒出来。
async function reportGameDelete(db, gameId) {
  const row = await first(db, "SELECT g.id AS id, d.page_id AS page_id FROM report_games g JOIN report_devices d ON d.id = g.device_id WHERE g.id = ?", gameId);
  if (!row) return json({ error: "游戏不存在" }, 404);
  await stmt(db, "UPDATE report_games SET hidden = 1, updated_at = ? WHERE id = ?", Date.now(), gameId).run();
  return json({ ok: true, gameId, hidden: true });
}

// 网站端手动添加一条游戏（解决「扫描不到 / 想先把新游戏记下来」的情况）。
// 归到该页面专属的「手动添加」虚拟设备下，与真实设备上报的记录互不干扰。
async function reportGameCreate(db, request, siteOperator, managerScope) {
  const body = await readJson(request);
  const title = clipStr(body.title, 200).trim();
  if (!title) return json({ error: "请填写游戏名" }, 400);

  // 归属页面：站点级操作者可选任意页面；被分配页面的管理者只能加到自己的页面。
  const pageId = await resolveDevicePageId(db, body.pageId);
  if (!siteOperator && !managerScope.has(pageId)) return json({ error: "没有操作权限" }, 403);

  const now = Date.now();
  const deviceId = MANUAL_DEVICE_PREFIX + pageId;
  const dev = await first(db, "SELECT id FROM report_devices WHERE id = ?", deviceId);
  if (!dev) {
    await stmt(
      db,
      "INSERT INTO report_devices(id, name, token, enabled, page_id, created_at, last_seen_at, last_sync_at) VALUES(?, ?, ?, 0, ?, ?, 0, 0)",
      deviceId, "手动添加", `#R-MANUAL-${randomHex(16).toUpperCase()}`, pageId, now
    ).run();
  }
  const id = `rg_${randomHex(8)}`;
  const key = `manual:${randomHex(8)}`;
  const tags = normalizeReportTags(body.tags).join(",");
  const rating = Math.max(0, Math.min(10, Math.floor(num(body.rating))));
  const cover = clipStr(body.coverUrl, 500).trim();
  await stmt(
    db,
    `INSERT INTO report_games(id, device_id, game_key, title, engine, source, installed, cover_url, cover_override,
        tags, note, review, rating, hidden, first_seen_at, last_seen_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, 1, '', ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    id, deviceId, key, title,
    clipStr(body.engine, 64), clipStr(body.source, 32) || "manual",
    /^https:\/\//i.test(cover) ? cover : "",
    tags, clipStr(body.note, MAX_REPORT_NOTE), clipStr(body.review, MAX_REPORT_REVIEW), rating,
    now, now, now
  ).run();
  return json({ ok: true, gameId: id, pageId }, 201);
}

// 封面图代理：把 VNDB / Bangumi 的外链图片经本站同源转发，
// 避开图床防盗链，也让它符合页面 CSP（img-src 'self'）。仅放行白名单图床。
async function reportCoverProxy(request) {
  const raw = new URL(request.url).searchParams.get("u") || "";
  let target;
  try { target = new URL(raw); } catch (error) { return json({ error: "非法的图片地址" }, 400); }
  if (target.protocol !== "https:" || !REPORT_COVER_HOSTS.has(target.hostname)) {
    return json({ error: "不允许的图片地址" }, 403);
  }
  let upstream;
  try {
    upstream = await fetch(target.toString(), {
      headers: { "User-Agent": "GalCollector/1.0 (cover proxy)", "Accept": "image/*" }
    });
  } catch (error) {
    return json({ error: "图片获取失败" }, 502);
  }
  if (!upstream.ok) return json({ error: "图片获取失败" }, 502);
  const type = upstream.headers.get("content-type") || "image/jpeg";
  if (!/^image\//i.test(type)) return json({ error: "非图片内容" }, 415);
  const headers = new Headers();
  headers.set("Content-Type", type);
  headers.set("Cache-Control", "public, max-age=604800, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(upstream.body, { status: 200, headers });
}

// 网站端「按名字搜封面」：把各来源的搜索接口收敛成统一格式 [{title, coverUrl, source, note}]。
// 站点级操作者 / 被分配页面的管理者才能调用（避免本站被当成公开搜索代理刷额度）。
async function reportCoverSearch(request, env) {
  const url = new URL(request.url);
  const source = (url.searchParams.get("source") || "nextmoe").trim();
  if (!COVER_SEARCH_SOURCES.has(source)) return json({ error: "不支持的封面来源" }, 400);
  const q = clipStr(url.searchParams.get("q"), 120).trim();
  if (!q) return json({ error: "请输入要搜索的游戏名" }, 400);
  let items;
  try {
    items = await coverSearchSource(source, q, env);
  } catch (error) {
    return json({ error: `搜索失败：${(error && error.message) || "网络错误"}` }, 502);
  }
  return json({ ok: true, source, query: q, items });
}

// 带超时的 fetch：上游图站偶发慢响应，避免拖垮 Worker。
async function coverSearchFetch(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), COVER_SEARCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function coverSearchSource(source, q, env) {
  // 未萌（聚合站）：匿名即可用，一次查询对齐 VNDB / Bangumi / Steam / DLsite / 批评空间 六源。
  // nsfw=true 才能搜到 R18 作品（故默认带上，覆盖更全）。
  if (source === "nextmoe") {
    const headers = { Accept: "application/json", "User-Agent": "GalCollector/1.0" };
    if (env && env.NEXTMOE_API_KEY) headers.Authorization = `Bearer ${env.NEXTMOE_API_KEY}`;
    const resp = await coverSearchFetch(
      `https://api.nextmoe.dev/v2/catalog/works?q=${encodeURIComponent(q)}&limit=${COVER_SEARCH_LIMIT}&nsfw=true`,
      { headers }
    );
    if (!resp.ok) throw new Error(`未萌返回 ${resp.status}`);
    const data = await resp.json();
    return (Array.isArray(data.items) ? data.items : []).map(it => {
      const cover = it.cover || it.cover_sfw || null;
      return {
        title: it.display_name || "",
        coverUrl: (cover && cover.url) || "",
        source: "nextmoe",
        width: (cover && cover.width) || 0,
        height: (cover && cover.height) || 0,
        note: cover && cover.source ? `未萌 · ${cover.source}` : "未萌"
      };
    }).filter(it => it.coverUrl);
  }
  if (source === "vndb") {
    const resp = await coverSearchFetch("https://api.vndb.org/kana/vn", {
      method: "POST",
      headers: { "content-type": "application/json", "User-Agent": "GalCollector/1.0" },
      body: JSON.stringify({ filters: ["search", "=", q], fields: "id,title,image.url", results: COVER_SEARCH_LIMIT })
    });
    if (!resp.ok) throw new Error(`VNDB 返回 ${resp.status}`);
    const data = await resp.json();
    return (Array.isArray(data.results) ? data.results : []).map(it => ({
      title: it.title || "",
      coverUrl: (it.image && it.image.url) || "",
      source: "vndb",
      note: "VNDB"
    })).filter(it => it.coverUrl);
  }
  if (source === "bangumi") {
    const resp = await coverSearchFetch("https://api.bgm.tv/v0/search/subjects", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "User-Agent": "GalCollector/1.0 (https://coccwlarn09.de5.net)"
      },
      body: JSON.stringify({ keyword: q, filter: { type: [4] }, limit: COVER_SEARCH_LIMIT })
    });
    if (!resp.ok) throw new Error(`Bangumi 返回 ${resp.status}`);
    const data = await resp.json();
    return (Array.isArray(data.data) ? data.data : []).map(it => {
      const img = it.images || {};
      return {
        title: it.name_cn || it.name || "",
        coverUrl: img.large || img.common || img.medium || "",
        source: "bangumi",
        note: it.date ? `Bangumi · ${it.date}` : "Bangumi"
      };
    }).filter(it => it.coverUrl);
  }
  // Steam：storesearch 只给横版小图，改用竖版库封面（个别条目缺图时前端显示占位）。
  const resp = await coverSearchFetch(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&cc=cn&l=schinese`,
    { headers: { Accept: "application/json", "User-Agent": "GalCollector/1.0" } }
  );
  if (!resp.ok) throw new Error(`Steam 返回 ${resp.status}`);
  const data = await resp.json();
  return (Array.isArray(data.items) ? data.items : []).map(it => ({
    title: it.name || "",
    coverUrl: `https://cdn.akamai.steamstatic.com/steam/apps/${it.id}/library_600x900.jpg`,
    source: "steam",
    note: "Steam"
  }));
}

// —— 自动补全封面：给「还没封面」的游戏，从多个来源一次搜齐候选，挑最匹配、质量最高的一张。——
// 只写 cover_auto（最低优先级），不覆盖手机上报的封面，也不覆盖网页手动挑的封面。
function coverNormTitle(s) {
  return String(s == null ? "" : s).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}
function coverBigrams(s) {
  const set = new Set();
  if (s.length <= 1) { if (s) set.add(s); return set; }
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}
// 游戏名相似度（0–1）：完全一致=1，包含关系≈0.92，否则用二元组 Dice 系数（对中/日文友好）。
function coverTitleSim(a, b) {
  const x = coverNormTitle(a), y = coverNormTitle(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.92;
  const A = coverBigrams(x), B = coverBigrams(y);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return (2 * inter) / (A.size + B.size);
}
// 从所有来源取候选（各源失败即忽略），归一为同一种结构。
async function coverAutofillCandidates(q, env) {
  const lists = await Promise.all([...COVER_SEARCH_SOURCES].map(async source => {
    try { return await coverSearchSource(source, q, env); } catch (error) { return []; }
  }));
  return lists.flat();
}
// 在候选里挑最优：先看名字相似度（须过门槛），再看分辨率（已知时），最后看来源优先级。
function pickBestCover(title, candidates) {
  let best = null;
  for (const item of candidates) {
    if (!item || !item.coverUrl) continue;
    const sim = coverTitleSim(title, item.title);
    if (sim < COVER_MATCH_MIN) continue;
    const area = (item.width || 0) * (item.height || 0);
    const score = sim * 1000 + Math.min(area / 100000, 50) + (COVER_SOURCE_RANK[item.source] || 0);
    if (!best || score > best.score) best = { score, sim, item };
  }
  return best;
}
// 批量：把指定范围内「没有任何封面」的游戏自动补一张（写进 cover_auto）。
async function reportCoverAutofill(db, request, env, siteOperator, managerScope) {
  const body = await readJson(request);
  const requested = Math.floor(num(body.limit)) || COVER_AUTOFILL_MAX;
  const limit = Math.max(1, Math.min(requested, COVER_AUTOFILL_MAX));
  const pageId = clipStr(body.pageId, 64).trim();
  if (!siteOperator && (!pageId || !managerScope.has(pageId))) return json({ error: "没有操作权限" }, 403);

  let sql = "SELECT g.id, g.game_key, g.title, d.page_id AS page_id FROM report_games g JOIN report_devices d ON d.id = g.device_id" +
    " WHERE g.hidden = 0 AND g.cover_url = '' AND g.cover_override = '' AND g.cover_auto = '' AND g.title <> ''";
  const values = [];
  if (pageId) { sql += " AND d.page_id = ?"; values.push(pageId); }
  sql += " ORDER BY g.last_played_at DESC, g.last_seen_at DESC LIMIT ?";
  values.push(limit);
  const games = await all(db, sql, ...values);

  const filled = [];
  const missed = [];
  const now = Date.now();
  for (const game of games) {
    let best = null;
    try { best = pickBestCover(game.title, await coverAutofillCandidates(game.title, env)); } catch (error) { best = null; }
    if (!best) { missed.push({ id: game.id, title: game.title }); continue; }
    await stmt(db, "UPDATE report_games SET cover_auto = ?, updated_at = ? WHERE id = ?",
      best.item.coverUrl, now, game.id).run();
    filled.push({ id: game.id, title: game.title, coverUrl: best.item.coverUrl, source: best.item.source });
  }
  return json({ ok: true, processed: games.length, filled, missed });
}

// 设备端（持有 #R- 令牌）读取 / 修改「我的游戏库归属哪个页面」。
async function reportDevicePages(db, request) {
  const token = reportToken(request);
  if (!token) return json({ error: "缺少或非法的上报令牌" }, 401);
  const device = await first(db, "SELECT * FROM report_devices WHERE token = ?", token);
  if (!device) return json({ error: "上报令牌无效" }, 401);
  let pages = [];
  try {
    pages = await all(db, "SELECT id, title, access FROM custom_pages ORDER BY sort ASC, created_at ASC");
  } catch (error) {
    pages = [];
  }
  return json({
    ok: true,
    deviceId: device.id,
    deviceName: device.name || "",
    pageId: device.page_id || MAIN_PAGE_ID,
    pages: [
      { id: MAIN_PAGE_ID, title: "主页面（默认）", access: "public" },
      ...pages.map(p => ({ id: p.id, title: p.title, access: p.access }))
    ]
  });
}

async function reportDeviceBindPage(db, request) {
  const token = reportToken(request);
  if (!token) return json({ error: "缺少或非法的上报令牌" }, 401);
  const device = await first(db, "SELECT * FROM report_devices WHERE token = ?", token);
  if (!device) return json({ error: "上报令牌无效" }, 401);
  if (!device.enabled) return json({ error: "该设备的上报令牌已被停用" }, 403);
  const body = await readJson(request);
  const pageId = clipStr(body.pageId, 80).trim() || MAIN_PAGE_ID;
  if (pageId !== MAIN_PAGE_ID) {
    const page = await first(db, "SELECT id FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "目标页面不存在" }, 400);
  }
  await stmt(db, "UPDATE report_devices SET page_id = ? WHERE id = ?", pageId, device.id).run();
  return json({ ok: true, pageId });
}

async function reportListEvents(db, url) {
  const limit = Math.min(500, Math.max(1, Math.floor(num(url.searchParams.get("limit")) || 200)));
  const rows = await all(
    db,
    "SELECT e.*, d.name AS device_name FROM report_events e JOIN report_devices d ON d.id = e.device_id ORDER BY e.time DESC, e.id DESC LIMIT ?",
    limit
  );
  return json({
    events: rows.map(row => ({
      time: row.time,
      deviceId: row.device_id,
      deviceName: row.device_name || "",
      key: row.game_key,
      title: row.title,
      type: row.type,
      detail: row.detail
    }))
  });
}

async function reportDeviceList(db) {
  const rows = await all(
    db,
    `SELECT d.*,
       (SELECT COUNT(*) FROM report_games g WHERE g.device_id = d.id) AS game_count,
       (SELECT COUNT(*) FROM report_games g WHERE g.device_id = d.id AND g.installed = 1) AS installed_count
     FROM report_devices d WHERE d.id NOT LIKE ? ORDER BY d.created_at ASC`,
    `${MANUAL_DEVICE_PREFIX}%`
  );
  return json({ devices: rows.map(mapReportDevice) });
}

// 校验并解析设备要绑定的页面 id：只接受 'main' 或已存在的自定义页面，否则回退主页面。
async function resolveDevicePageId(db, value) {
  const pageId = clipStr(value, 80).trim();
  if (!pageId || pageId === MAIN_PAGE_ID) return MAIN_PAGE_ID;
  const page = await first(db, "SELECT id FROM custom_pages WHERE id = ?", pageId);
  return page ? pageId : MAIN_PAGE_ID;
}

async function reportDeviceCreate(db, request) {
  const body = await readJson(request);
  const name = clipStr(body.name, 64).trim() || "未命名设备";
  const pageId = await resolveDevicePageId(db, body.pageId);
  const now = Date.now();
  const id = `rdev_${randomHex(8)}`;
  const token = newReportToken();
  await stmt(
    db,
    "INSERT INTO report_devices(id, name, token, enabled, page_id, created_at, last_seen_at, last_sync_at) VALUES(?, ?, ?, 1, ?, ?, 0, 0)",
    id, name, token, pageId, now
  ).run();
  const row = await first(
    db,
    "SELECT d.*, 0 AS game_count, 0 AS installed_count FROM report_devices d WHERE d.id = ?",
    id
  );
  return json({ device: mapReportDevice(row) }, 201);
}

async function reportDeviceUpdate(db, request, id) {
  const row = await first(db, "SELECT * FROM report_devices WHERE id = ?", id);
  if (!row) return json({ error: "设备不存在" }, 404);
  const body = await readJson(request);
  const sets = [];
  const values = [];
  if (typeof body.name === "string") {
    sets.push("name = ?");
    values.push(clipStr(body.name, 64).trim() || "未命名设备");
  }
  if (typeof body.enabled === "boolean") {
    sets.push("enabled = ?");
    values.push(body.enabled ? 1 : 0);
  }
  if (body.pageId != null) {
    sets.push("page_id = ?");
    values.push(await resolveDevicePageId(db, body.pageId));
  }
  if (body.regenerateToken) {
    sets.push("token = ?");
    values.push(newReportToken());
  }
  if (!sets.length) return json({ error: "没有可更新的字段" }, 400);
  values.push(id);
  await stmt(db, `UPDATE report_devices SET ${sets.join(", ")} WHERE id = ?`, ...values).run();
  const updated = await first(
    db,
    `SELECT d.*,
       (SELECT COUNT(*) FROM report_games g WHERE g.device_id = d.id) AS game_count,
       (SELECT COUNT(*) FROM report_games g WHERE g.device_id = d.id AND g.installed = 1) AS installed_count
     FROM report_devices d WHERE d.id = ?`,
    id
  );
  return json({ device: mapReportDevice(updated) });
}

async function reportDeviceDelete(db, id) {
  const row = await first(db, "SELECT id FROM report_devices WHERE id = ?", id);
  if (!row) return json({ error: "设备不存在" }, 404);
  await batch(db, [
    stmt(db, "DELETE FROM report_games WHERE device_id = ?", id),
    stmt(db, "DELETE FROM report_events WHERE device_id = ?", id),
    stmt(db, "DELETE FROM report_devices WHERE id = ?", id)
  ]);
  return json({ ok: true });
}

// 估算数据库当前占用的字节数。
// D1 没有直接暴露「已用字节」的接口，这里遍历**全部 9 张表**逐表统计
// 文本字节 + 每行固定开销 + 库文件基础开销来估算（偏保守，宁可高估不低估）。
// 表不存在时（例如 0002 迁移尚未执行）跳过该表，不影响其余统计。
async function estimateUsageBytes(db) {
  const safe = sql => first(db, sql).catch(() => null);
  const [entries, logs, archives, devices, sessions, loginAttempts, loginRecords, rateLimits, clans, settings] = await Promise.all([
    first(db, `SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(id,'')) + LENGTH(COALESCE(clan_id,'')) + LENGTH(COALESCE(role,''))
        + LENGTH(COALESCE(name,'')) + LENGTH(COALESCE(owner_token,''))), 0) AS text_bytes FROM entries`),
    first(db, `SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(type,'')) + LENGTH(COALESCE(clan,'')) + LENGTH(COALESCE(details,''))
        + LENGTH(COALESCE(operator,'')) + LENGTH(COALESCE(token,''))), 0) AS text_bytes FROM logs`),
    first(db, `SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(period,'')) + LENGTH(COALESCE(payload,''))), 0) AS text_bytes FROM archives`),
    safe(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(COALESCE(token,''))), 0) AS text_bytes FROM device_tokens`),
    safe(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(COALESCE(token,''))), 0) AS text_bytes FROM sessions`),
    safe(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(COALESCE(ip,''))), 0) AS text_bytes FROM login_attempts`),
    safe(`SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(kind,'')) + LENGTH(COALESCE(ip,'')) + LENGTH(COALESCE(user_agent,''))
        + LENGTH(COALESCE(detail,'')) + LENGTH(COALESCE(token,''))), 0) AS text_bytes FROM login_records`),
    safe(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(COALESCE(scope,'')) + LENGTH(COALESCE(ip,''))), 0) AS text_bytes FROM rate_limits`),
    safe(`SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(id,'')) + LENGTH(COALESCE(name,'')) + LENGTH(COALESCE(tag,''))
        + LENGTH(COALESCE(rank,'')) + LENGTH(COALESCE(category,'')) + LENGTH(COALESCE(time,''))
        + LENGTH(COALESCE(requirement,''))), 0) AS text_bytes FROM clans`),
    safe(`SELECT COUNT(*) AS n,
      COALESCE(SUM(LENGTH(COALESCE(key,'')) + LENGTH(COALESCE(value,''))), 0) AS text_bytes FROM settings`)
  ]);

  const table = (label, row, rowBytes) => {
    const count = num(row && row.n);
    return { label, count, bytes: num(row && row.text_bytes) + count * rowBytes };
  };
  // 逐表明细（用于管理员面板展示，让"全部数据"一目了然）。
  const tables = {
    entries: table("报名记录", entries, ENTRY_ROW_BYTES),
    logs: table("审计日志", logs, LOG_ROW_BYTES),
    archives: table("历史归档", archives, ARCHIVE_ROW_BYTES),
    devices: table("设备令牌", devices, DEVICE_ROW_BYTES),
    sessions: table("管理员会话", sessions, SESSION_ROW_BYTES),
    loginAttempts: table("登录尝试", loginAttempts, LOGIN_ROW_BYTES),
    loginRecords: table("登入记录", loginRecords, LOGIN_RECORD_ROW_BYTES),
    rateLimits: table("限流记录", rateLimits, RATE_ROW_BYTES),
    clans: table("部落配置", clans, CLAN_ROW_BYTES),
    settings: table("系统设置", settings, SETTINGS_ROW_BYTES)
  };
  let bytes = BASE_DB_BYTES;
  const counts = {};
  for (const key of Object.keys(tables)) {
    bytes += tables[key].bytes;
    counts[key] = tables[key].count;
  }
  return { bytes, counts, tables };
}

async function storageLimitBytes(db, env) {
  const envValue = Number.parseInt(env && env.STORAGE_LIMIT_BYTES, 10);
  if (Number.isInteger(envValue) && envValue > 0) return envValue;
  const row = await first(db, "SELECT value FROM settings WHERE key = 'storageLimitBytes'");
  const stored = Number.parseInt(row && row.value, 10);
  if (Number.isInteger(stored) && stored > 0) return stored;
  return DEFAULT_STORAGE_LIMIT_BYTES;
}

// 异常/风险告警，用于在管理员面板里提醒（这就是「通知管理员」的落点）。
function buildStorageAlerts(stats) {
  const alerts = [];
  const percent = Math.round(stats.percent * 100);
  if (stats.percent >= 0.8) {
    alerts.push({ level: "critical", message: `存储使用率已达 ${percent}%，接近服务器额度上限，请尽快清理或扩容。` });
  } else if (stats.percent > STORAGE_PRUNE_TRIGGER) {
    alerts.push({ level: "warn", message: `存储使用率 ${percent}% 已超过 ${Math.round(STORAGE_PRUNE_TRIGGER * 100)}%，系统会自动清理超期的最旧记录。` });
  }
  if (stats.counts.entries24h >= ALERT_ENTRIES_24H) {
    alerts.push({ level: "warn", message: `最近 24 小时新增报名 ${stats.counts.entries24h} 条，疑似异常批量提交，请留意。` });
  }
  if (stats.counts.logs24h >= ALERT_LOGS_24H) {
    alerts.push({ level: "warn", message: `最近 24 小时新增日志 ${stats.counts.logs24h} 条，疑似异常刷量，请留意。` });
  }
  if (stats.counts.logs >= ALERT_LOG_ROWS) {
    alerts.push({ level: "warn", message: `审计日志累计已达 ${stats.counts.logs} 条，增长较快，建议留意。` });
  }
  return alerts;
}

async function readLastPrune(db) {
  const row = await first(db, "SELECT value FROM settings WHERE key = 'lastStoragePrune'");
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

async function storageStats(db, env) {
  const usage = await estimateUsageBytes(db);
  const limit = await storageLimitBytes(db, env);
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const cut = Date.now() - RECORD_PROTECT_MS;
  const [protectedRow, oldestRow, recentEntries, recentLogs, lastPrune] = await Promise.all([
    first(db, "SELECT COUNT(*) AS n FROM entries WHERE created_at >= ?", cut),
    first(db, "SELECT MIN(created_at) AS t FROM entries"),
    first(db, "SELECT COUNT(*) AS n FROM entries WHERE created_at >= ?", dayAgo),
    first(db, "SELECT COUNT(*) AS n FROM logs WHERE time >= ?", dayAgo),
    readLastPrune(db)
  ]);
  const stats = {
    usedBytes: usage.bytes,
    limitBytes: limit,
    percent: limit > 0 ? Math.min(1, usage.bytes / limit) : 0,
    counts: {
      ...usage.counts,
      entries24h: num(recentEntries && recentEntries.n),
      logs24h: num(recentLogs && recentLogs.n)
    },
    // 逐表明细（表名 → 条数/占用字节），供管理端展示"全部数据"分布。
    tables: usage.tables,
    protectedEntries: num(protectedRow && protectedRow.n),
    oldestEntryAt: num(oldestRow && oldestRow.t) || null,
    pruneTriggerPercent: STORAGE_PRUNE_TRIGGER,
    protectDays: Math.round(RECORD_PROTECT_MS / (24 * 60 * 60 * 1000)),
    protectedSince: cut,
    lastPrune
  };
  stats.alerts = buildStorageAlerts(stats);
  return stats;
}

// 容量治理核心：使用率 > 50% 时，从最旧的自愿清理记录开始删，直到回落到 45% 以下。
// 硬约束：3 个月内的记录永不删除；先删报名、再删超期日志；删多少、最早删到何时都会回报。
async function pruneStorage(db, env) {
  const limit = await storageLimitBytes(db, env);
  const before = await estimateUsageBytes(db);
  const trigger = limit * STORAGE_PRUNE_TRIGGER;
  const target = limit * STORAGE_PRUNE_TARGET;
  const cutoff = Date.now() - RECORD_PROTECT_MS;
  const report = {
    triggered: false,
    finishedAt: Date.now(),
    limitBytes: limit,
    beforeBytes: before.bytes,
    afterBytes: before.bytes,
    deletedEntries: 0,
    deletedLogs: 0,
    oldestDeletedAt: null,
    protectedEntries: 0,
    reachedTarget: false
  };
  if (before.bytes <= trigger) return report;
  report.triggered = true;

  let current = before.bytes;

  // 1) 先清理超过保护期（3 个月）的最旧报名记录。
  for (let guard = 0; guard < 500 && current > target; guard += 1) {
    const rows = await all(
      db,
      `SELECT id, created_at,
        LENGTH(COALESCE(id,'')) + LENGTH(COALESCE(clan_id,'')) + LENGTH(COALESCE(role,''))
        + LENGTH(COALESCE(name,'')) + LENGTH(COALESCE(owner_token,'')) + ${ENTRY_ROW_BYTES} AS bytes
       FROM entries WHERE created_at < ? ORDER BY created_at ASC, id ASC LIMIT 200`,
      cutoff
    );
    if (!rows.length) break;
    const ids = rows.map(row => row.id);
    await stmt(db, "DELETE FROM entries WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(ids)).run();
    for (const row of rows) {
      report.deletedEntries += 1;
      report.oldestDeletedAt = row.created_at;
      current -= num(row.bytes);
    }
  }

  // 2) 仍高于目标，再清理超过保护期的最旧审计日志。
  for (let guard = 0; guard < 500 && current > target; guard += 1) {
    const rows = await all(
      db,
      `SELECT id,
        LENGTH(COALESCE(type,'')) + LENGTH(COALESCE(clan,'')) + LENGTH(COALESCE(details,''))
        + LENGTH(COALESCE(operator,'')) + LENGTH(COALESCE(token,'')) + ${LOG_ROW_BYTES} AS bytes
       FROM logs WHERE time < ? ORDER BY id ASC LIMIT 300`,
      cutoff
    );
    if (!rows.length) break;
    const ids = rows.map(row => row.id);
    await stmt(db, "DELETE FROM logs WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(ids)).run();
    for (const row of rows) {
      report.deletedLogs += 1;
      current -= num(row.bytes);
    }
  }

  report.afterBytes = Math.max(0, current);
  report.reachedTarget = current <= target;
  const protectedRow = await first(db, "SELECT COUNT(*) AS n FROM entries WHERE created_at >= ?", cutoff);
  report.protectedEntries = num(protectedRow && protectedRow.n);
  report.finishedAt = Date.now();

  if (report.deletedEntries || report.deletedLogs) {
    const oldest = report.oldestDeletedAt
      ? formatDateTime(report.oldestDeletedAt)
      : "无";
    await stmt(
      db,
      "INSERT INTO logs(time, type, clan, details, operator, token) VALUES(?, 'REMOVE', '系统维护', ?, '系统', '容量治理')",
      Date.now(),
      `容量超过 ${Math.round(STORAGE_PRUNE_TRIGGER * 100)}%，自动清理：报名 ${report.deletedEntries} 条、日志 ${report.deletedLogs} 条（最早至 ${oldest}）；3 个月内记录已保留`
    ).run();
  }
  await stmt(
    db,
    "INSERT INTO settings(key, value) VALUES('lastStoragePrune', ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    JSON.stringify(report)
  ).run();
  return report;
}

// 清理过期/无用的临时行，避免长期运行后这类表无界增长：
//  - 已过期的管理员会话（令牌失效机制，过期即失效即删）
//  - 早已超出窗口的登录尝试、限流计数
// 这些数据「过期即无用」，删除不影响任何正常功能；表不存在（迁移未执行）时自动跳过。
async function cleanupTransient(db) {
  const now = Date.now();
  const removed = { sessions: 0, rateLimits: 0, loginAttempts: 0, loginRecords: 0 };
  const tasks = [
    ["sessions", "DELETE FROM sessions WHERE expires_at < ?", [now]],
    ["rateLimits", "DELETE FROM rate_limits WHERE window_start < ?", [now - 24 * 60 * 60 * 1000]],
    ["loginAttempts", "DELETE FROM login_attempts WHERE window_start < ?", [now - LOGIN_WINDOW_MS * 4]],
    ["loginRecords", "DELETE FROM login_records WHERE time < ?", [now - LOGIN_RECORD_RETENTION_MS]]
  ];
  for (const [key, sql, values] of tasks) {
    try {
      const result = await stmt(db, sql, ...values).run();
      removed[key] = num(result && result.meta && result.meta.changes);
    } catch (error) {
      // 迁移未执行 / 表不存在时忽略，不影响主流程。
    }
  }
  return removed;
}

// 由 Cron 定时触发 / 管理员手动触发。
export async function runMaintenance(env) {
  const db = env && env.DB;
  if (!db) return null;
  try {
    const prune = await pruneStorage(db, env);
    const cleaned = await cleanupTransient(db);
    return { prune, cleaned };
  } catch (error) {
    console.error("Storage maintenance failed:", { message: error && error.message, stack: error && error.stack });
    return null;
  }
}

async function adminToken(request, db) {
  const match = /^Bearer (.+)$/.exec(request.headers.get("authorization") || "");
  if (!match) return null;
  const row = await first(db, "SELECT expires_at FROM sessions WHERE token = ?", match[1]);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await stmt(db, "DELETE FROM sessions WHERE token = ?").bind(match[1]).run();
    return null;
  }
  return match[1];
}

// ---------------------------------------------------------------------------
// 管理者相关：会话、权限与可查看密码的加解密。
// 管理者的会话令牌与管理员分开存放（manager_sessions），因此管理者令牌
// 不会被 adminToken() 认作管理员；需要管理员的接口仍会自动拒绝管理者。
// ---------------------------------------------------------------------------

// 把存在数据库里的 JSON 字符串数组安全地解析为字符串数组。
function parseStringArray(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value.map(item => String(item)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

// 随机生成一个便于抄写、不含易混字符（0/O/1/I/L）的用户名。
function randomManagerName() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
}

async function uniqueManagerName(db) {
  for (let i = 0; i < 20; i += 1) {
    const name = randomManagerName();
    if (!(await first(db, "SELECT id FROM managers WHERE name = ?", name))) return name;
  }
  return `MGR${randomHex(4).toUpperCase()}`;
}

// 读取（或首次生成）用于加解密管理者密码的密钥，存于 settings，仅服务端可见。
async function managerSecret(db) {
  const existing = await first(db, "SELECT value FROM settings WHERE key = 'managerSecretKey'");
  if (existing && existing.value) return existing.value;
  const secret = randomHex(32);
  await stmt(db, "INSERT INTO settings(key, value) VALUES('managerSecretKey', ?) ON CONFLICT(key) DO NOTHING")
    .bind(secret).run();
  const stored = await first(db, "SELECT value FROM settings WHERE key = 'managerSecretKey'");
  return (stored && stored.value) || secret;
}

async function managerCryptoKey(db) {
  const secret = await managerSecret(db);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`manager-pwd:${secret}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// 加密管理者密码，格式 `enc:<ivHex>:<cipherHex>`；解密仅用于「管理员查看密码」。
async function encryptManagerPassword(db, plain) {
  const key = await managerCryptoKey(db);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain));
  return `enc:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipher))}`;
}

async function decryptManagerPassword(db, stored) {
  const match = /^enc:([0-9a-f]+):([0-9a-f]+)$/i.exec(String(stored || ""));
  if (!match) return "";
  try {
    const key = await managerCryptoKey(db);
    const iv = hexToBytes(match[1]);
    const data = hexToBytes(match[2]);
    if (!iv || !data) return "";
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return new TextDecoder().decode(plain);
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// 采集 App 签名密钥保险箱（仅站点级操作者可见）。
// 密钥本体（.keystore 的 base64）与口令加密后存进 settings，避免明文落库；
// 解密只在「查看」接口里发生，供管理员查看 / 下载 / 替换。
// ---------------------------------------------------------------------------
const SIGNING_VAULT_SETTING_KEY = "signingKeyVault";

async function signingVaultKey(db) {
  const secret = await managerSecret(db);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`signing-vault:${secret}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encryptSigningVault(db, payload) {
  const key = await signingVaultKey(db);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  return `enc:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipher))}`;
}

async function decryptSigningVault(db, stored) {
  const match = /^enc:([0-9a-f]+):([0-9a-f]+)$/i.exec(String(stored || ""));
  if (!match) return null;
  try {
    const key = await signingVaultKey(db);
    const iv = hexToBytes(match[1]);
    const data = hexToBytes(match[2]);
    if (!iv || !data) return null;
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
}

// 页面访问密码：以 managerSecret 派生的 HMAC 密钥签发「解锁令牌」，无需落库。
async function pageUnlockKey(db) {
  const secret = await managerSecret(db);
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`page-unlock:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}
async function signPageUnlock(db, pageId) {
  const exp = Date.now() + PAGE_UNLOCK_TTL_MS;
  const key = await pageUnlockKey(db);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${pageId}.${exp}`));
  return `${exp}.${bytesToHex(new Uint8Array(signature))}`;
}
async function verifyPageUnlock(db, pageId, token) {
  const match = /^(\d+)\.([0-9a-f]+)$/i.exec(String(token || ""));
  if (!match) return false;
  const exp = Number.parseInt(match[1], 10);
  if (!exp || exp < Date.now()) return false;
  const signature = hexToBytes(match[2]);
  if (!signature) return false;
  try {
    const key = await pageUnlockKey(db);
    return await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(`${pageId}.${exp}`));
  } catch {
    return false;
  }
}
// 前端把「页面 id → 解锁令牌」整体放在 X-Page-Tokens 头里，随 /api/pages 一起发送。
function pageUnlockTokens(request) {
  const raw = request.headers.get("x-page-tokens");
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

// 解析管理者会话令牌：命中 manager_sessions 且未过期，返回对应 managers 行。
async function managerSession(request, db) {
  const match = /^Bearer (.+)$/.exec(request.headers.get("authorization") || "");
  if (!match) return null;
  let row;
  try {
    row = await first(db, "SELECT * FROM manager_sessions WHERE token = ?", match[1]);
  } catch {
    return null; // 迁移未执行、表不存在时视为未登录
  }
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await stmt(db, "DELETE FROM manager_sessions WHERE token = ?").bind(match[1]).run();
    return null;
  }
  const manager = await first(db, "SELECT * FROM managers WHERE id = ?", row.manager_id);
  if (!manager) return null;
  // 被封禁的管理者：立即失效其会话，等同未登录。
  if (num(manager.disabled)) {
    await stmt(db, "DELETE FROM manager_sessions WHERE manager_id = ?").bind(manager.id).run();
    return null;
  }
  return manager;
}

// 清洗管理员提交的权限数组：只保留白名单内、去重。
function normalizeManagerPermissions(input) {
  const list = Array.isArray(input) ? input : [];
  const clean = [];
  for (const item of list) {
    const value = String(item || "");
    if (MANAGER_PERMISSIONS.has(value) && !clean.includes(value)) clean.push(value);
  }
  return clean;
}

// 清洗页面绑定：仅保留确实存在的页面 id，去重。
// 通配符（*）表示「全部页面」：仅在 allowWildcard 为真（内置管理员）时保留。
function normalizeManagerPageIds(input, validIds, allowWildcard = false) {
  const list = Array.isArray(input) ? input : [];
  const clean = [];
  for (const item of list) {
    const value = String(item || "").trim();
    if (!value) continue;
    if (value === ALL_PAGES_WILDCARD) {
      if (allowWildcard && !clean.includes(value)) clean.push(value);
      continue;
    }
    if ((!validIds || validIds.has(value)) && !clean.includes(value)) clean.push(value);
  }
  return clean;
}

async function currentPageIdSet(db) {
  try {
    const rows = await all(db, "SELECT id FROM custom_pages");
    return new Set(rows.map(row => row.id));
  } catch {
    return new Set();
  }
}

function managerPermissionsOf(row) {
  return parseStringArray(row && row.permissions);
}

// 管理者是否对某页面有管理权：被分配该页，或持有「全部页面」通配（*）。
function managerHasPage(row, pageId) {
  const ids = parseStringArray(row && row.page_ids);
  return ids.includes(ALL_PAGES_WILDCARD) || ids.includes(pageId);
}

// 管理者的页面作用域：通配（*）时对任何页面都返回 true，否则按被分配的页面集合判断。
function managerPageScope(row) {
  const ids = parseStringArray(row && row.page_ids);
  const wildcard = ids.includes(ALL_PAGES_WILDCARD);
  const set = new Set(ids);
  return { wildcard, has: (id) => wildcard || set.has(id) };
}

// 「站点级管理者」：持有「全部页面」通配的管理者（内置管理员）。
// 与管理员一样，可执行站点级设置（/api/settings）与页面管理等操作。
function isSuperManager(row) {
  return !!row && managerPageScope(row).wildcard;
}

// 解析「站点级操作者」：真正的管理员（ADMIN 会话），或持有「全部页面」通配的管理员。
// 返回 { name, token, owner }；owner 为 true 表示真正的管理员。无站点级权限时返回 null。
// 站点级设置 / 管理接口据此放行——管理员行为完全不变，管理员获得同样的站点级能力。
async function siteOperator(request, db) {
  if (await adminToken(request, db)) {
    return { name: "管理员", token: ADMIN_LOG_TOKEN, owner: true };
  }
  const manager = await managerSession(request, db);
  if (manager && isSuperManager(manager)) {
    return { name: SUPER_MANAGER_NAME, token: manager.tag || manager.id, owner: false };
  }
  return null;
}

// 管理者自己看到的信息：不含「特别标签」，也不含他人的页面权限。
function managerSelfView(row) {
  return {
    id: row.id,
    name: row.name,
    permissions: managerPermissionsOf(row),
    pageIds: parseStringArray(row.page_ids)
  };
}

// 内置「管理员」：管理员能看到它、可调整它的权限勾选，
// 但它固定绑定「全部页面（含以后新增的页面）」，且不可删除 / 封禁 / 改名。
// 幂等：首次调用时创建，之后若被误改则自愈（恢复通配页面绑定、解除封禁、改回固定名）。
async function ensureSuperManager(db) {
  try {
    const existing = await first(db, "SELECT * FROM managers WHERE id = ?", SUPER_MANAGER_ID);
    if (!existing) {
      // 随机生成一个初始密码：管理员可在「管理者管理」里重置后查看 / 使用。
      const password = randomHex(6);
      const hash = await hashPassword(password, null, 10000);
      const enc = await encryptManagerPassword(db, password);
      const now = Date.now();
      await stmt(
        db,
        "INSERT OR IGNORE INTO managers(id, name, password_hash, password_enc, tag, permissions, page_ids, disabled, created_at, updated_at) " +
          "VALUES(?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
        SUPER_MANAGER_ID, SUPER_MANAGER_NAME, hash, enc, SUPER_MANAGER_TAG,
        JSON.stringify([...MANAGER_PERMISSIONS]), JSON.stringify([ALL_PAGES_WILDCARD]), now, now
      ).run();
      return;
    }
    // 自愈：固定名 + 固定标签 + 固定通配页面绑定 + 解除封禁。
    const ids = parseStringArray(existing.page_ids);
    const nameOk = String(existing.name || "") === SUPER_MANAGER_NAME;
    const tagOk = String(existing.tag || "") === SUPER_MANAGER_TAG;
    const scopeOk = ids.includes(ALL_PAGES_WILDCARD);
    const enabled = !num(existing.disabled);
    if (nameOk && tagOk && scopeOk && enabled) return;
    await stmt(
      db,
      "UPDATE managers SET name = ?, tag = ?, page_ids = ?, disabled = 0, updated_at = ? WHERE id = ?",
      SUPER_MANAGER_NAME, SUPER_MANAGER_TAG, JSON.stringify([ALL_PAGES_WILDCARD]), Date.now(), SUPER_MANAGER_ID
    ).run();
  } catch (error) {
    // 迁移未执行 / 表不存在时静默跳过。
    console.warn("ensureSuperManager failed:", error && error.message);
  }
}

// 管理者写入的数据其归属标记为「特别标签」（#MGR-XXXXXX）。
// 该标签只对管理员可见：其余人查看时统一打码，避免暴露管理者身份。
function maskManagerToken(token, isAdmin) {
  const value = String(token || "");
  if (isAdmin) return value;
  return /^#MGR-/i.test(value) ? "#MGR-******" : value;
}

// 在「管理员 / 管理者」之间解析当前请求身份，供各处路由按角色裁剪权限。
// 管理员优先；命中管理员后不再解析管理者，避免两者互相污染。
async function requestActor(request, db) {
  if (await adminToken(request, db)) return { admin: true, manager: null };
  return { admin: false, manager: await managerSession(request, db) };
}


function passwordMatches(candidate, configured) {
  if (typeof configured !== "string" || !configured) return false;
  const left = new TextEncoder().encode(candidate);
  const right = new TextEncoder().encode(configured);
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    difference |= (left[i] || 0) ^ (right[i] || 0);
  }
  return difference === 0;
}

function bytesToHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g), byte => parseInt(byte, 16));
}

// 允许通过环境变量覆盖迭代次数（付费版可调高），并做范围约束，防止误配。
function passwordIterations(env) {
  const value = Number.parseInt(env && env.PASSWORD_HASH_ITERATIONS, 10);
  if (Number.isInteger(value) &&
      value >= MIN_PASSWORD_HASH_ITERATIONS && value <= MAX_PASSWORD_HASH_ITERATIONS) {
    return value;
  }
  return PASSWORD_HASH_ITERATIONS;
}

// 参考开源社区常用做法：随机盐 + PBKDF2-HMAC-SHA256（Web Crypto）。
// 存储格式：`<iterations>$<saltHex>$<hashHex>`（自描述，便于日后平滑调参）。
async function hashPassword(password, saltHex, iterations) {
  const rounds = iterations || PASSWORD_HASH_ITERATIONS;
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  if (!salt) throw new Error("invalid password salt");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds },
    key,
    256
  );
  return `${rounds}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, encoded) {
  const [iterationText, saltHex, expectedHex, extra] = String(encoded || "").split("$");
  const rounds = Number(iterationText);
  const expected = hexToBytes(expectedHex || "");
  if (extra !== undefined || !Number.isInteger(rounds) ||
      rounds < MIN_PASSWORD_HASH_ITERATIONS || rounds > MAX_PASSWORD_HASH_ITERATIONS || !expected) {
    return false;
  }
  const actualHex = (await hashPassword(password, saltHex, rounds)).split("$")[2];
  return passwordMatches(actualHex, expectedHex);
}

async function recordLoginAttempt(db, request, now) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  await stmt(db, "DELETE FROM login_attempts WHERE window_start <= ?")
    .bind(now - LOGIN_WINDOW_MS).run();
  const attempt = await first(
    db,
    `INSERT INTO login_attempts(ip, window_start, count) VALUES(?, ?, 1)
     ON CONFLICT(ip) DO UPDATE SET
       window_start = CASE WHEN login_attempts.window_start <= ? THEN excluded.window_start ELSE login_attempts.window_start END,
       count = CASE WHEN login_attempts.window_start <= ? THEN 1 ELSE login_attempts.count + 1 END
     RETURNING count`,
    ip, now, now - LOGIN_WINDOW_MS, now - LOGIN_WINDOW_MS
  );
  return attempt?.count || 1;
}

async function adminPasswordConfigured(db, env) {
  if (typeof env.ADMIN_PASSWORD === "string" && env.ADMIN_PASSWORD) return true;
  return !!(await first(db, "SELECT value FROM settings WHERE key = 'adminPasswordHash'"));
}

// Resolve the current password in priority order: Secret, then stored hash.
// There is intentionally no built-in default credential.
async function verifyCurrentAdminPassword(db, env, candidate) {
  const configuredPassword = typeof env.ADMIN_PASSWORD === "string" ? env.ADMIN_PASSWORD : "";
  if (configuredPassword) return passwordMatches(candidate, configuredPassword);
  const storedHash = await first(db, "SELECT value FROM settings WHERE key = 'adminPasswordHash'");
  if (storedHash) return verifyPassword(candidate, storedHash.value);
  return false;
}

async function setupAdminPassword(request, env) {
  const db = env.DB;
  if (await recordLoginAttempt(db, request, Date.now()) > 8) {
    return json({ error: "尝试次数过多，请稍后再试" }, 429);
  }
  if (await adminPasswordConfigured(db, env)) {
    return json({ error: "登录密码已初始化" }, 409);
  }

  const body = await readJson(request);
  const password = String(body.password || "");
  if (password.length < 12 || password.length > 128) {
    return json({ error: "密码需为 12 至 128 个字符" }, 400);
  }

  const envSetupToken = typeof env.ADMIN_SETUP_TOKEN === "string" ? env.ADMIN_SETUP_TOKEN : "";
  const storedSetupToken = await first(db, "SELECT value FROM settings WHERE key = 'admin_setup_token'");
  if (!envSetupToken && !storedSetupToken) {
    return json({ error: "尚未配置一次性授权码，请先设置 ADMIN_SETUP_TOKEN Secret" }, 503);
  }

  const token = String(body.token || "");
  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return json({ error: "一次性授权码无效" }, 403);
  }
  const expected = envSetupToken || storedSetupToken.value;
  if (!expected || !passwordMatches(token, expected)) {
    return json({ error: "一次性授权码无效或已使用" }, 403);
  }

  const encoded = await hashPassword(password, null, passwordIterations(env));
  const inserted = await first(
    db,
    `INSERT INTO settings(key, value)
     SELECT 'adminPasswordHash', ?
     WHERE (EXISTS (SELECT 1 FROM settings WHERE key = 'admin_setup_token' AND value = ?)
            OR ? <> '')
       AND NOT EXISTS (SELECT 1 FROM settings WHERE key = 'adminPasswordHash')
     RETURNING key`,
    encoded, token, envSetupToken
  );
  if (!inserted) {
    return json({ error: "一次性授权码无效、已使用或登录密码已初始化" }, 409);
  }
  if (!envSetupToken && storedSetupToken) {
    await stmt(db, "DELETE FROM settings WHERE key = 'admin_setup_token' AND value = ?")
      .bind(storedSetupToken.value).run();
  }
  const sessionToken = randomHex(24);
  const expiresAt = Date.now() + ADMIN_SESSION_MS;
  await stmt(db, "INSERT INTO sessions(token, created_at, expires_at) VALUES(?, ?, ?)")
    .bind(sessionToken, Date.now(), expiresAt).run();
  await recordLoginRecord(db, request, { kind: "admin", success: 1, detail: "初始化管理员密码并登录" });
  return json({ ok: true, adminToken: sessionToken, expiresAt });
}

// ---------------------------------------------------------------------------
// 微信批量导入：解析固定格式的多行文本
// 兼容两种来源：
//   1) 手动按「部落 | 昵称 | 本数 | 角色」整理（每行一条，后两项可省略）；
//   2) 直接粘贴微信群「接龙」结果（带序号，如「1. 张三 19本」）：
//      自动忽略 #接龙、标题行，去掉序号，按空格解析「昵称 本数 角色」。
// 若请求里已指定默认部落，行首可省略部落名。
// 「本数」取 ALLOWED_TH，「角色」默认正选（正选/替补）。
// ---------------------------------------------------------------------------
const IMPORT_SEPARATOR = /[|｜\t]+/;
const IMPORT_NUMBER_PREFIX = /^\s*\d+\s*[.、．)）:：]\s*/;
const IMPORT_ROLE_ALIASES = {
  "正选": "main", "主选": "main", "主力": "main", "main": "main",
  "替补": "sub", "候补": "sub", "备选": "sub", "sub": "sub"
};

function normalizeClanKey(value) {
  return String(value || "").replace(/[\s（）()【】\[\]！!·.。]/g, "").toLowerCase();
}

function resolveClanExact(token, clans) {
  const raw = String(token || "").trim();
  const key = normalizeClanKey(raw);
  if (!key) return null;
  return clans.find(c => String(c.id).toLowerCase() === raw.toLowerCase()) ||
    clans.find(c => normalizeClanKey(c.name) === key) || null;
}

function resolveClan(token, clans) {
  const raw = String(token || "").trim();
  const key = normalizeClanKey(raw);
  if (!key) return null;
  const byId = clans.find(c => String(c.id).toLowerCase() === raw.toLowerCase());
  if (byId) return byId;
  const exact = clans.find(c => normalizeClanKey(c.name) === key);
  if (exact) return exact;
  // 模糊「包含」匹配要求部落名至少 2 个字符。否则一个名为「1」之类的单字部落
  // 会吞掉任何含该字符的导入行（如「张三 16本」），把整行误判给它、昵称被解析成空。
  return clans.find(c => {
    const name = normalizeClanKey(c.name);
    if (name.length < 2) return false;
    return name.includes(key) || key.includes(name);
  }) || null;
}

function resolveHeaderClan(line, clans) {
  const exact = resolveClanExact(line, clans);
  if (exact) return exact;
  const normalized = normalizeClanKey(line);
  return clans.find(c => {
    const name = normalizeClanKey(c.name);
    return normalized.startsWith(name) && /(联赛报名|报名接龙|联赛接龙)/.test(line);
  }) || null;
}

// 行首若带部落名则剥离（兼容「部落 昵称」与「部落 | 昵称」两种写法）。
function stripLeadingClan(body, clans) {
  const separated = body.split(IMPORT_SEPARATOR).map(part => part.trim());
  if (separated.length > 1) {
    const clan = resolveClan(separated[0], clans);
    if (clan) return { clan, rest: separated.slice(1).join(" | ") };
  }
  const tokens = body.split(/[\s|｜\t]+/).filter(Boolean);
  for (let count = 1; count <= Math.min(3, tokens.length); count += 1) {
    const clan = resolveClanExact(tokens.slice(0, count).join(" "), clans);
    if (clan) return { clan, rest: tokens.slice(count).join(" ") };
  }
  for (let count = 1; count <= Math.min(3, tokens.length); count += 1) {
    const clan = resolveClan(tokens.slice(0, count).join(" "), clans);
    if (clan) return { clan, rest: tokens.slice(count).join(" ") };
  }
  return null;
}

// 解析单条内容：优先按分隔符切分；否则按「微信接龙」的空格写法，
// 从末尾剥离「角色」「本数」，余下即为昵称（允许昵称含空格）。
function parseEntryFields(body) {
  if (IMPORT_SEPARATOR.test(body)) {
    const parts = body.split(IMPORT_SEPARATOR).map(part => part.trim()).filter(Boolean);
    if (!parts.length) return null;
    let th = "";
    let role = null;
    for (const extra of parts.slice(1)) {
      if (!th && ALLOWED_TH.has(extra) && extra) { th = extra; continue; }
      const mapped = IMPORT_ROLE_ALIASES[extra] || IMPORT_ROLE_ALIASES[extra.toLowerCase()];
      if (mapped) role = mapped;
    }
    return { name: parts[0], th, role };
  }
  const tokens = body.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  let th = "";
  let role = null;
  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1];
    const mapped = IMPORT_ROLE_ALIASES[last] || IMPORT_ROLE_ALIASES[last.toLowerCase()];
    if (mapped && !role) { role = mapped; tokens.pop(); continue; }
    if (ALLOWED_TH.has(last) && last && !th) { th = last; tokens.pop(); continue; }
    break;
  }
  return { name: tokens.join(" ").trim(), th, role };
}

function parseImportLines(text, clans, defaultClanId, defaultRole) {
  const defaultClan = defaultClanId ? clans.find(c => c.id === defaultClanId) || null : null;
  const rows = String(text || "").split(/\r?\n/)
    .map((raw, index) => ({ raw, lineNo: index + 1 }))
    .filter(row => row.raw.trim() && !row.raw.trim().startsWith("#"));

  // 出现带序号的行即视为「微信接龙」格式：无序号的行按标题处理并忽略。
  const isRelay = rows.some(row => IMPORT_NUMBER_PREFIX.test(row.raw.trim()));
  let headerClan = null;
  const parsed = [];

  for (const { raw, lineNo } of rows) {
    const trimmed = raw.trim();
    if (isRelay && !IMPORT_NUMBER_PREFIX.test(trimmed)) {
      if (!defaultClan && !headerClan) {
        headerClan = resolveHeaderClan(trimmed, clans);
      }
      continue;
    }
    const body = trimmed.replace(IMPORT_NUMBER_PREFIX, "").trim();
    if (!body) continue;

    let clan = defaultClan || headerClan;
    let rest = body;
    const stripped = stripLeadingClan(body, clans);
    const explicitClan = IMPORT_SEPARATOR.test(body)
      ? resolveClanExact(body.split(IMPORT_SEPARATOR)[0], clans)
      : null;
    const fallbackClan = defaultClan || headerClan;
    if (stripped && IMPORT_SEPARATOR.test(body) &&
        (!fallbackClan || explicitClan || stripped.clan.id === fallbackClan.id)) {
      clan = stripped.clan;
      rest = stripped.rest;
    } else if (!clan && stripped) {
      clan = stripped.clan;
      rest = stripped.rest;
    }
    if (!clan) {
      parsed.push({ line: lineNo, raw: trimmed, ok: false, reason: "未找到对应部落" });
      continue;
    }
    const fields = parseEntryFields(rest);
    const name = fields ? fields.name.slice(0, 40) : "";
    if (!name) {
      parsed.push({ line: lineNo, raw: trimmed, ok: false, reason: "昵称为空" });
      continue;
    }
    const role = fields.role || defaultRole;
    parsed.push({
      line: lineNo, raw: trimmed, ok: true,
      clanId: clan.id, clanName: clan.name, name, th: fields.th,
      role: role === "sub" ? "sub" : "main"
    });
  }
  return parsed;
}

// ---------------------------------------------------------------------------
// 自定义页面：主界面之外可无限新增页面，每页可设为「公开」或「仅管理员」。
// 页内可开启“数据填报表”，字段由管理员自定义，用于外人报名、填报表、记录游玩状态等。
// ---------------------------------------------------------------------------
function safeParseObject(raw) {
  try {
    const value = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
// 通用安全解析：保留数组 / 数字 / 字符串 / 对象等原始类型（用于工作记录附带数据）。失败回落 null。
function safeParseJson(raw) {
  try { return JSON.parse(raw == null ? "null" : raw); }
  catch { return null; }
}

// 读取已存字段定义（含内部 key），异常一律回落为空数组。
function parsePageFields(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    if (!Array.isArray(value)) return [];
    const clean = [];
    for (const item of value.slice(0, MAX_PAGE_FIELDS)) {
      const label = String((item && item.label) || "").trim().slice(0, MAX_FIELD_LABEL);
      if (!label) continue;
      let type = PAGE_FIELD_TYPES.has(item && item.type) ? item.type : "text";
      const entry = { key: item && item.key ? String(item.key) : `f${clean.length}`, label, type };
      if (PAGE_OPTION_FIELD_TYPES.has(type)) {
        entry.options = (Array.isArray(item.options) ? item.options : [])
          .map(option => String(option).trim().slice(0, MAX_FIELD_LABEL)).filter(Boolean).slice(0, MAX_FIELD_OPTIONS);
        if (!entry.options.length) entry.type = "text";
      }
      clean.push(entry);
    }
    return clean;
  } catch {
    return [];
  }
}

// 清洗管理员提交的字段定义：自动分配 key，去重、限长、限数量。
function sanitizePageFields(input) {
  if (!Array.isArray(input)) return [];
  const clean = [];
  const seen = new Set();
  for (const item of input.slice(0, MAX_PAGE_FIELDS)) {
    const label = String((item && item.label) || "").trim().slice(0, MAX_FIELD_LABEL);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    let type = PAGE_FIELD_TYPES.has(item && item.type) ? item.type : "text";
    const entry = { key: `f${clean.length}`, label, type };
    if (type === "select") {
      entry.options = (Array.isArray(item.options) ? item.options : [])
        .map(option => String(option).trim().slice(0, MAX_FIELD_LABEL)).filter(Boolean).slice(0, MAX_FIELD_OPTIONS);
      if (!entry.options.length) entry.type = "text";
    }
    clean.push(entry);
  }
  return clean;
}

// 解析页面自带的段位选项（每页独立，与管理者的「段位管理」对应）。
// 结构 [{ value, label, color }]，与全局段位库一致；异常或空值回落为 []。
function parseRanks(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    if (!Array.isArray(value)) return [];
    const clean = [];
    const seen = new Set();
    for (const item of value.slice(0, MAX_RANK_OPTIONS)) {
      const label = String((item && (item.label || item.value)) || "").trim().slice(0, 20);
      if (!label || seen.has(label)) continue;
      seen.add(label);
      clean.push({ value: label, label, color: VALID_COLORS.has(item && item.color) ? item.color : "sky" });
    }
    return clean;
  } catch {
    return [];
  }
}

// 清洗管理者/管理员提交的页面段位：去重、限长、限数量；返回 [] 表示该页面不使用段位。
function sanitizeRanks(input) {
  if (!Array.isArray(input)) return [];
  const clean = [];
  const seen = new Set();
  for (const item of input.slice(0, MAX_RANK_OPTIONS)) {
    const label = String((item && (item.label || item.value)) || "").trim().slice(0, 20);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    clean.push({ value: label, label, color: VALID_COLORS.has(item && item.color) ? item.color : "sky" });
  }
  return clean;
}

// 解析页面自带的「本数」选项（每页独立，管理者/管理员可维护）。
// 结构为字符串数组，如 ["19本","18本","15本及以下"]；异常或空值回落为 []。
function parseThOptions(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    if (!Array.isArray(value)) return [];
    const clean = [];
    const seen = new Set();
    for (const item of value.slice(0, MAX_TH_OPTIONS)) {
      const label = String((item && (item.label || item.value)) != null ? (item.label || item.value) : item)
        .trim().slice(0, MAX_TH_LABEL);
      if (!label || seen.has(label)) continue;
      seen.add(label);
      clean.push(label);
    }
    return clean;
  } catch {
    return [];
  }
}

// 清洗管理者/管理员提交的页面本数选项：去重、限长、限数量；返回 [] 表示该页面不使用自定义本数。
function sanitizeThOptions(input) {
  if (!Array.isArray(input)) return [];
  const clean = [];
  const seen = new Set();
  for (const item of input.slice(0, MAX_TH_OPTIONS)) {
    const label = String((item && (item.label || item.value)) != null ? (item.label || item.value) : item)
      .trim().slice(0, MAX_TH_LABEL);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    clean.push(label);
  }
  return clean;
}

// 归一化「时间」字段：仅接受 HH:MM（24 小时制），非法值回落为空字符串。
function normalizeTimeValue(raw) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw == null ? "" : raw).trim());
  if (!m) return "";
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return "";
  return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
}

// 依据字段定义清洗一条录入数据：仅保留已定义字段，限长，并按类型归一化。
// 文本 / 数字 / 日期 / 邮箱 / 网址：留字符串；勾选：'1' 或 ''；下拉 / 单选：须命中选项；多选：选项数组。
// ranks 非空时额外保留一个系统段位字段 __rank；thOptions 非空时额外保留一个系统本数字段 __th
// （取值须在对应选项库内）。
function sanitizePageItemData(fields, input, ranks = [], thOptions = []) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const data = {};
  for (const field of fields) {
    const raw = source[field.key];
    if (field.type === "checkbox") {
      data[field.key] = (raw === true || raw === 1 || raw === "1" || raw === "on" || raw === "true") ? "1" : "";
      continue;
    }
    if (field.type === "multiselect") {
      const list = Array.isArray(raw) ? raw : String(raw == null ? "" : raw).split(",");
      const seen = [];
      for (const v of list) {
        const value = String(v).trim().slice(0, MAX_FIELD_LABEL);
        if (value && field.options.includes(value) && !seen.includes(value)) seen.push(value);
        if (seen.length >= MAX_FIELD_OPTIONS) break;
      }
      data[field.key] = seen;
      continue;
    }
    let value = String(raw == null ? "" : raw).trim().slice(0, MAX_FIELD_VALUE);
    if (field.type === "number") value = value.replace(/[^0-9.\-]/g, "").slice(0, 40);
    else if (field.type === "date") value = value.replace(/[^0-9-]/g, "").slice(0, 10);
    else if (field.type === "time") value = normalizeTimeValue(value);
    else if ((field.type === "radio" || field.type === "select") && value && !field.options.includes(value)) value = "";
    data[field.key] = value;
  }
  if (Array.isArray(ranks) && ranks.length) {
    let rank = String(source.__rank == null ? "" : source.__rank).trim().slice(0, 20);
    if (rank && !ranks.some(r => r.value === rank)) rank = "";
    data.__rank = rank;
  }
  if (Array.isArray(thOptions) && thOptions.length) {
    let th = String(source.__th == null ? "" : source.__th).trim().slice(0, MAX_TH_LABEL);
    if (th && !thOptions.includes(th)) th = "";
    data.__th = th;
  }
  return data;
}

// 一条清洗后的数据是否「至少填写了一项」：多选是数组，空数组不算已填。
function hasAnyFieldValue(data) {
  return Object.values(data || {}).some(value => Array.isArray(value) ? value.length > 0 : Boolean(value));
}

// 校验并归一化 IANA 时区名（如 Asia/Kuala_Lumpur）。非法值一律回落为空字符串，
// 表示「跟随上层（页面回落站点、站点回落默认马来西亚）」。
function sanitizeTimezone(value) {
  const tz = String(value == null ? "" : value).trim().slice(0, MAX_TIMEZONE);
  if (!tz) return "";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch (error) {
    return "";
  }
}

// 解析页面功能模块开关：只保留已知键，值为布尔；未开启的键不写入（节省存储）。
function parseModules(value) {
  let parsed = null;
  if (typeof value === "string" && value) {
    try { parsed = JSON.parse(value); } catch (error) { parsed = null; }
  } else if (value && typeof value === "object") {
    parsed = value;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out = {};
  for (const key of MODULE_KEYS) {
    if (parsed[key]) out[key] = true;
  }
  return out;
}

// 本页文案：键 -> 文本。用于让页面管理者本页自定义术语与文字
// （例如把页面里的「部落」改成「游戏记录」）。键名与全站文案一致；
// 空值表示不覆盖该键，回落到全站文案或元素自带默认文案。
function parsePageTexts(value) {
  let parsed = null;
  if (typeof value === "string" && value) {
    try { parsed = JSON.parse(value); } catch (error) { parsed = null; }
  } else if (value && typeof value === "object") {
    parsed = value;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out = {};
  let count = 0;
  for (const [key, val] of Object.entries(parsed)) {
    if (count >= MAX_TEXT_ENTRIES) break;
    const text = String(val == null ? "" : val).slice(0, MAX_TEXT_VALUE);
    if (text) { out[String(key).slice(0, 60)] = text; count += 1; }
  }
  return out;
}

// 本页工作布局：把「工作记录」页的模块拆分到「工作子页面」，并支持本页自定义提醒。
// 归一化入参（可为 JSON 字符串或对象）→ { modules: string[], reminders: object[] }。
// modules 为工作模块 id（有序，去重，上限 40）；reminders 为自定义提醒（上限 30）。
const WORKLAYOUT_MAX_MODULES = 40;
const WORKLAYOUT_MAX_REMINDERS = 30;
const WORKLAYOUT_REMINDER_LEVELS = new Set(["info", "warn", "good"]);
function sanitizeWorkLayout(value) {
  let parsed = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value || "{}"); } catch (error) { parsed = null; }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) parsed = {};
  const out = { modules: [], reminders: [] };
  const mods = Array.isArray(parsed.modules) ? parsed.modules : [];
  for (const mod of mods) {
    const id = String(mod == null ? "" : mod).trim();
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) continue;
    if (out.modules.includes(id)) continue;
    out.modules.push(id);
    if (out.modules.length >= WORKLAYOUT_MAX_MODULES) break;
  }
  const rems = Array.isArray(parsed.reminders) ? parsed.reminders : [];
  for (const rem of rems) {
    if (!rem || typeof rem !== "object") continue;
    const title = String(rem.title == null ? "" : rem.title).trim().slice(0, 60);
    const text = String(rem.text == null ? "" : rem.text).trim().slice(0, 300);
    if (!title && !text) continue;
    const sectionId = String(rem.section == null ? "" : rem.section).trim();
    const section = /^[A-Za-z0-9_-]{1,20}$/.test(sectionId) ? sectionId : "misc";
    const level = WORKLAYOUT_REMINDER_LEVELS.has(rem.level) ? rem.level : "info";
    const icon = String(rem.icon == null ? "" : rem.icon).replace(/[^A-Za-z0-9-]/g, "").slice(0, 40) || "fa-bell";
    const rawId = String(rem.id == null ? "" : rem.id).trim();
    const id = /^[A-Za-z0-9_-]{1,40}$/.test(rawId) ? rawId : ("r_" + randomHex(5));
    out.reminders.push({ id, section, level, icon, title, text });
    if (out.reminders.length >= WORKLAYOUT_MAX_REMINDERS) break;
  }
  return out;
}
function parseWorkLayout(value) { return sanitizeWorkLayout(value); }

// 通用自定义模块（Custom Blocks）：本页 / 主界面可自由组合的模块，随云端同步。
// 归一化入参（可为 JSON 字符串或数组）→ 模块数组：[{ id, type, title, config }]（最多 40 项）。
// 每种 type 有各自的 config 清洗规则；未知 type 整块丢弃；未知 config 字段忽略。
const PAGE_BLOCK_MAX = 40;
const PAGE_BLOCK_TYPES = new Set(["todo", "counter", "form", "notes", "links", "table", "progress", "gallery", "stats", "rich"]);
const PAGE_BLOCK_FIELD_TYPES = new Set(["text", "number", "date", "select"]);
// 模块 / 子条目的 id：合法（^[A-Za-z0-9_-]{1,40}$）则保留，否则重新生成 "b_" + randomHex(4)。
function blockItemId(rawId) {
  const id = String(rawId == null ? "" : rawId).trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : ("b_" + randomHex(4));
}
// 文本字段安全转字符串并截断到 max 字符（null / undefined 转为空串）。
function blockStr(value, max) {
  return String(value == null ? "" : value).slice(0, max);
}
// 按类型清洗单个模块的 config；未知字段一律忽略。
function sanitizeBlockConfig(type, rawConfig) {
  const cfg = rawConfig && typeof rawConfig === "object" && !Array.isArray(rawConfig) ? rawConfig : {};
  if (type === "todo") {
    const items = [];
    const src = Array.isArray(cfg.items) ? cfg.items : [];
    for (const it of src) {
      if (items.length >= 100) break;
      if (!it || typeof it !== "object") continue;
      items.push({ id: blockItemId(it.id), text: blockStr(it.text, 120), done: !!it.done });
    }
    return { items };
  }
  if (type === "counter") {
    return { unit: blockStr(cfg.unit, 12), value: num(cfg.value), note: blockStr(cfg.note, 120) };
  }
  if (type === "form") {
    // 字段定义（最多 8 个）：key 合法且唯一，type 白名单，options 仅 select 用。
    const fields = [];
    const fieldKeys = [];
    const srcFields = Array.isArray(cfg.fields) ? cfg.fields : [];
    for (const f of srcFields) {
      if (fields.length >= 8) break;
      if (!f || typeof f !== "object") continue;
      const key = String(f.key == null ? "" : f.key).trim();
      if (!/^[A-Za-z0-9_]{1,30}$/.test(key) || fieldKeys.includes(key)) continue;
      fieldKeys.push(key);
      const type = PAGE_BLOCK_FIELD_TYPES.has(f.type) ? f.type : "text";
      const options = [];
      if (type === "select") {
        const srcOpts = Array.isArray(f.options) ? f.options : [];
        for (const o of srcOpts) {
          if (options.length >= 20) break;
          const opt = blockStr(o, 20);
          if (opt) options.push(opt);
        }
      }
      fields.push({ key, label: blockStr(f.label, 30), type, options });
    }
    // 数据行（最多 500）：at 为毫秒时间戳（非法则用当前时间），values 仅保留已定义字段。
    const records = [];
    const srcRecords = Array.isArray(cfg.records) ? cfg.records : [];
    for (const r of srcRecords) {
      if (records.length >= 500) break;
      if (!r || typeof r !== "object") continue;
      const at = Number(r.at);
      const rawValues = r.values && typeof r.values === "object" && !Array.isArray(r.values) ? r.values : {};
      const values = {};
      for (const key of fieldKeys) {
        if (Object.prototype.hasOwnProperty.call(rawValues, key)) values[key] = blockStr(rawValues[key], 200);
      }
      records.push({ id: blockItemId(r.id), at: Number.isFinite(at) ? at : Date.now(), values });
    }
    return { fields, records };
  }
  if (type === "notes") {
    return { text: blockStr(cfg.text, 2000) };
  }
  if (type === "links") {
    const items = [];
    const src = Array.isArray(cfg.items) ? cfg.items : [];
    for (const it of src) {
      if (items.length >= 50) break;
      if (!it || typeof it !== "object") continue;
      items.push({
        id: blockItemId(it.id),
        label: blockStr(it.label, 30),
        url: blockStr(it.url, 500),
        // icon 仅保留 FontAwesome 图标类名允许的字符（字母 / 数字 / 连字符）。
        icon: String(it.icon == null ? "" : it.icon).replace(/[^A-Za-z0-9-]/g, "").slice(0, 40)
      });
    }
    return { items };
  }
  if (type === "table") {
    // 列定义（最多 8 列）：key 合法且唯一。
    const columns = [];
    const colKeys = [];
    const srcCols = Array.isArray(cfg.columns) ? cfg.columns : [];
    for (const c of srcCols) {
      if (columns.length >= 8) break;
      if (!c || typeof c !== "object") continue;
      const key = String(c.key == null ? "" : c.key).trim();
      if (!/^[A-Za-z0-9_]{1,30}$/.test(key) || colKeys.includes(key)) continue;
      colKeys.push(key);
      columns.push({ key, label: blockStr(c.label, 30) });
    }
    // 数据行（最多 500）：cells 仅保留已定义列。
    const rows = [];
    const srcRows = Array.isArray(cfg.rows) ? cfg.rows : [];
    for (const r of srcRows) {
      if (rows.length >= 500) break;
      if (!r || typeof r !== "object") continue;
      const rawCells = r.cells && typeof r.cells === "object" && !Array.isArray(r.cells) ? r.cells : {};
      const cells = {};
      for (const key of colKeys) {
        if (Object.prototype.hasOwnProperty.call(rawCells, key)) cells[key] = blockStr(rawCells[key], 200);
      }
      rows.push({ id: blockItemId(r.id), cells });
    }
    return { columns, rows };
  }
  if (type === "progress") {
    // 进度条（最多 30 项）：每项 label + value / max。
    const items = [];
    const src = Array.isArray(cfg.items) ? cfg.items : [];
    for (const it of src) {
      if (items.length >= 30) break;
      if (!it || typeof it !== "object") continue;
      items.push({ id: blockItemId(it.id), label: blockStr(it.label, 60), value: num(it.value), max: num(it.max) });
    }
    return { items };
  }
  if (type === "gallery") {
    // 图集（最多 60 张）：url + caption。url 仅截断长度，安全性在前端渲染时校验。
    const items = [];
    const src = Array.isArray(cfg.items) ? cfg.items : [];
    for (const it of src) {
      if (items.length >= 60) break;
      if (!it || typeof it !== "object") continue;
      items.push({ id: blockItemId(it.id), url: blockStr(it.url, 500), caption: blockStr(it.caption, 80) });
    }
    return { items };
  }
  if (type === "stats") {
    // 数据看板（最多 30 项）：label + value（纯展示，手动维护）。
    const items = [];
    const src = Array.isArray(cfg.items) ? cfg.items : [];
    for (const it of src) {
      if (items.length >= 30) break;
      if (!it || typeof it !== "object") continue;
      items.push({ id: blockItemId(it.id), label: blockStr(it.label, 40), value: blockStr(it.value, 60) });
    }
    return { items };
  }
  if (type === "rich") {
    return { text: blockStr(cfg.text, 4000) };
  }
  return {};
}
// 归一化页码级自定义模块数组：非法 type 整块丢弃，重复 / 非法 id 处理，config 按类型清洗。
function sanitizePageBlocks(value) {
  let parsed = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value || "[]"); } catch (error) { parsed = null; }
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of parsed) {
    if (out.length >= PAGE_BLOCK_MAX) break;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const type = String(raw.type == null ? "" : raw.type).trim();
    if (!PAGE_BLOCK_TYPES.has(type)) continue;
    const id = blockItemId(raw.id);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, type, title: String(raw.title == null ? "" : raw.title).trim().slice(0, 60), config: sanitizeBlockConfig(type, raw.config) });
  }
  return out;
}
function parsePageBlocks(value) { return sanitizePageBlocks(value); }

// 气泡菜单与权限配置（menuConfig）：管理员在云端配置「每个功能项给 访客 / 管理者 / 管理员 谁看、
// 归到哪个功能大类、排在第几」，也可按页面（pages 字段）单独覆盖。全站生效、随云端同步。
// 结构（全部可选，缺省即沿用代码默认）：
//   { groups: [gid...], order: [key...], itemGroups: { key: gid }, itemRoles: { key: { visitor, manager, admin } },
//     pages: { pageId: { groups, order, itemGroups, itemRoles } } }
const MENU_GROUP_IDS = new Set(["nav", "content", "data", "system", "me"]);
const MENU_ROLE_KEYS = ["visitor", "manager", "admin"];
const MENU_CONFIG_MAX_KEYS = 300;
const MENU_OVERRIDE_MAX_PAGES = 60;
// 只保留显式给出的角色键（未给出的键表示「沿用默认可见性」）。
function sanitizeMenuRoles(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  let any = false;
  for (const role of MENU_ROLE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(raw, role)) { out[role] = !!raw[role]; any = true; }
  }
  return any ? out : null;
}
// 清洗一次「菜单配置」（不含 pages，避免递归）：返回规范化的对象（可能为空对象）。
function sanitizeMenuConfigBody(parsed) {
  const out = {};
  if (Array.isArray(parsed.groups)) {
    const groups = [];
    for (const g of parsed.groups) {
      const id = String(g == null ? "" : g).trim();
      if (MENU_GROUP_IDS.has(id) && !groups.includes(id)) groups.push(id);
      if (groups.length >= MENU_GROUP_IDS.size) break;
    }
    if (groups.length) out.groups = groups;
  }
  if (Array.isArray(parsed.order)) {
    const order = [];
    for (const k of parsed.order) {
      const key = String(k == null ? "" : k).trim().slice(0, 60);
      if (key && !order.includes(key)) order.push(key);
      if (order.length >= MENU_CONFIG_MAX_KEYS) break;
    }
    if (order.length) out.order = order;
  }
  if (parsed.itemGroups && typeof parsed.itemGroups === "object" && !Array.isArray(parsed.itemGroups)) {
    const map = {};
    let n = 0;
    for (const [k, v] of Object.entries(parsed.itemGroups)) {
      if (n >= MENU_CONFIG_MAX_KEYS) break;
      const key = String(k).trim().slice(0, 60);
      const gid = String(v == null ? "" : v).trim();
      if (key && MENU_GROUP_IDS.has(gid)) { map[key] = gid; n++; }
    }
    if (Object.keys(map).length) out.itemGroups = map;
  }
  if (parsed.itemRoles && typeof parsed.itemRoles === "object" && !Array.isArray(parsed.itemRoles)) {
    const map = {};
    let n = 0;
    for (const [k, v] of Object.entries(parsed.itemRoles)) {
      if (n >= MENU_CONFIG_MAX_KEYS) break;
      const key = String(k).trim().slice(0, 60);
      const roles = sanitizeMenuRoles(v);
      if (key && roles) { map[key] = roles; n++; }
    }
    if (Object.keys(map).length) out.itemRoles = map;
  }
  return out;
}
function sanitizeMenuConfig(value) {
  let parsed = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value || "{}"); } catch (error) { parsed = null; }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out = sanitizeMenuConfigBody(parsed);
  if (parsed.pages && typeof parsed.pages === "object" && !Array.isArray(parsed.pages)) {
    const pages = {};
    let n = 0;
    for (const [pid, cfg] of Object.entries(parsed.pages)) {
      if (n >= MENU_OVERRIDE_MAX_PAGES) break;
      const id = String(pid).trim().slice(0, 40);
      if (!id || !cfg || typeof cfg !== "object" || Array.isArray(cfg)) continue;
      const sub = sanitizeMenuConfigBody(cfg);
      if (Object.keys(sub).length) { pages[id] = sub; n++; }
    }
    if (Object.keys(pages).length) out.pages = pages;
  }
  return out;
}
function parseMenuConfig(value) { return sanitizeMenuConfig(value); }

// 归一化页面创建 / 更新入参；existing 为原有行（更新时按字段部分更新）。
function normalizePageInput(body, existing) {
  const base = existing || {};
  const title = String(body.title != null ? body.title : base.title || "").trim().slice(0, MAX_PAGE_TITLE);
  if (!title) return { error: "页面标题不能为空" };
  const subtitle = String(body.subtitle != null ? body.subtitle : base.subtitle || "").trim().slice(0, MAX_PAGE_TITLE);
  const icon = String(body.icon != null ? body.icon : base.icon || "").trim().slice(0, MAX_PAGE_ICON);
  const accessRaw = body.access != null ? body.access : base.access;
  const access = PAGE_ACCESS.has(accessRaw) ? accessRaw : "public";
  const content = String(body.content != null ? body.content : base.content || "").slice(0, MAX_PAGE_CONTENT);
  const formEnabled = body.formEnabled != null ? !!body.formEnabled : !!base.form_enabled;
  const submitRaw = body.submitAccess != null ? body.submitAccess : base.submit_access;
  const submitAccess = PAGE_ACCESS.has(submitRaw) ? submitRaw : "public";
  const fields = body.fields != null ? sanitizePageFields(body.fields) : parsePageFields(base.fields);
  const ranks = body.ranks != null ? sanitizeRanks(body.ranks) : parseRanks(base.rank_options);
  const thOptions = body.thOptions != null ? sanitizeThOptions(body.thOptions) : parseThOptions(base.th_options);
  // 本页字体：留空表示跟随全站字体设置（''）。font_scale 仅接受白名单值。
  const fontFamily = String(body.fontFamily != null ? body.fontFamily : base.font_family || "").trim().slice(0, 160);
  const fontScaleRaw = String(body.fontScale != null ? body.fontScale : base.font_scale || "");
  const fontScale = FONT_SCALE_VALUES.has(fontScaleRaw) ? fontScaleRaw : "";
  // 本页文案：未传则回落到原值；整包替换。
  const texts = body.texts != null ? parsePageTexts(body.texts) : parsePageTexts(base.texts);
  // 本页时区：留空表示跟随站点时区；非同站点的管理者可把本页设为自己国家地区的时间。
  const timezone = sanitizeTimezone(body.timezone != null ? body.timezone : base.timezone);
  // 本页功能模块开关：联盟报名倒计时 / 部落战可开时间，默认关闭，由页面管理者按页开启。
  const modules = body.modules != null ? parseModules(body.modules) : parseModules(base.modules);
  // 管理员接管本页：由管理员直接管理该页、无需访问密码（新增页面默认由前端勾选）。
  const takeover = body.takeover != null ? !!body.takeover : !!num(base.takeover);
  // 本页工作布局：显示哪些工作模块 + 本页自定义提醒，随云端同步。
  const worklayout = body.worklayout != null ? sanitizeWorkLayout(body.worklayout) : sanitizeWorkLayout(base.worklayout);
  // 本页自定义模块（通用模块）：待办 / 打卡 / 表单 / 笔记 / 链接 / 表格，随云端同步。
  const blocks = body.blocks != null ? sanitizePageBlocks(body.blocks) : sanitizePageBlocks(base.blocks);
  return { title, subtitle, icon, access, content, formEnabled, submitAccess, fields, ranks, thOptions, fontFamily, fontScale, texts, timezone, modules, worklayout, blocks, takeover };
}

// 解析页面访问密码的开关与密码：开启后非授权访问者需输入密码才能查看页面内容与数据。
// 返回 { enabled, hash }（hash 为 PBKDF2 存储串，'' 表示未设置）；校验失败返回 { error }。
async function resolvePagePassword(env, body, base) {
  const enabled = body.pagePasswordEnabled != null
    ? !!body.pagePasswordEnabled
    : !!num(base && base.page_password_enabled);
  const raw = typeof body.pagePassword === "string" ? body.pagePassword : "";
  let hash = String((base && base.page_password_hash) || "");
  let enabledFinal = enabled;
  if (raw) {
    if (raw.length < PAGE_PASSWORD_MIN || raw.length > PAGE_PASSWORD_MAX) {
      return { error: `页面访问密码长度需为 ${PAGE_PASSWORD_MIN}-${PAGE_PASSWORD_MAX} 位` };
    }
    hash = await hashPassword(raw, null, passwordIterations(env));
    enabledFinal = true;
  } else if (enabled && !hash) {
    return { error: "开启页面访问密码前，请先设置密码" };
  }
  if (!enabledFinal) hash = "";
  return { enabled: enabledFinal, hash };
}

// 组装页面清单：非管理员只能看到公开页面；页面内的录入数据一并返回（含能否提交标记）。
async function buildPagesPayload(db, { admin, device, manager, unlockTokens = {} }) {
  let pageRows = [];
  try {
    pageRows = await all(db, "SELECT * FROM custom_pages ORDER BY sort ASC, created_at ASC");
  } catch (error) {
    pageRows = []; // 迁移未执行时优雅降级为空列表
  }
  // 管理者只额外看到「被分配的页面」；其他页面权限一律不可见。
  const managerPages = manager ? managerPageScope(manager) : { wildcard: false, has: () => false };
  const visible = pageRows.filter(page =>
    admin || page.access === "public" || managerPages.has(page.id)
  );
  // 已开启访问密码的页面：管理员 / 页面所有者（被分配的管理者）无需密码；
  // 其余访问者须携带有效的解锁令牌，否则只返回页面元信息（不含内容与数据）。
  const unlockedIds = new Set();
  for (const page of visible) {
    if (!num(page.page_password_enabled)) continue;
    if (admin || managerPages.has(page.id)) continue;
    const token = unlockTokens[page.id];
    if (token && await verifyPageUnlock(db, page.id, token)) unlockedIds.add(page.id);
  }
  let itemRows = [];
  if (visible.length) {
    try {
      itemRows = await all(db, "SELECT * FROM page_items ORDER BY created_at ASC, id ASC");
    } catch (error) {
      itemRows = [];
    }
  }
  const byPage = new Map();
  for (const row of itemRows) {
    if (!byPage.has(row.page_id)) byPage.set(row.page_id, []);
    byPage.get(row.page_id).push(row);
  }
  // 工作记录附带数据（手动开销 / 固定开销 / 储蓄目标 / 存款债务等）：按页面返回，跨设备共用同一份。
  let worklogRows = [];
  if (visible.length) {
    try {
      worklogRows = await all(db, "SELECT * FROM worklog_data");
    } catch (error) {
      worklogRows = []; // 迁移未执行时优雅降级（前端回落本机旧数据）
    }
  }
  const worklogByPage = new Map();
  for (const row of worklogRows) {
    if (!worklogByPage.has(row.page_id)) worklogByPage.set(row.page_id, {});
    worklogByPage.get(row.page_id)[row.kind] = safeParseJson(row.data);
  }
  // 每个自定义页面各自一份部落与报名（主页面部落 page_id = 'main'，不在此返回）。
  let clanRows = [];
  let entryRows = [];
  if (visible.length) {
    try {
      clanRows = await all(db, "SELECT * FROM clans WHERE page_id != ? ORDER BY sort ASC", MAIN_PAGE_ID);
      entryRows = await all(db, "SELECT * FROM entries ORDER BY created_at ASC, id ASC");
    } catch (error) {
      clanRows = [];
      entryRows = [];
    }
  }
  const clansByPage = new Map();
  for (const row of clanRows) {
    if (!clansByPage.has(row.page_id)) clansByPage.set(row.page_id, []);
    clansByPage.get(row.page_id).push(row);
  }
  const entriesByClan = new Map();
  for (const row of entryRows) {
    if (!entriesByClan.has(row.clan_id)) entriesByClan.set(row.clan_id, []);
    entriesByClan.get(row.clan_id).push(row);
  }
  const pages = visible.map(page => {
    const assigned = admin || managerPages.has(page.id);
    // 页面访问密码：开启后，非管理员且非页面所有者须先解锁才能看到内容与数据。
    const locked = !!num(page.page_password_enabled) && !assigned && !unlockedIds.has(page.id);
    // 被分配页面的管理者对本页拥有全部管理能力（与管理者权限勾选框解耦）。
    const canViewOwners = !locked && assigned;
    const canManageItems = !locked && assigned;
    const canSubmit = !locked && !!page.form_enabled && (
      assigned ||
      (page.access === "public" && page.submit_access === "public")
    );
    const mineRows = locked ? [] : (byPage.get(page.id) || []);
    const items = mineRows.slice(0, MAX_PAGE_ITEMS).map(row => {
      const mine = !!(device && row.owner_token === device);
      const item = {
        id: row.id,
        data: safeParseObject(row.data),
        createdAt: formatDateTime(row.created_at)
      };
      if (canViewOwners || mine) {
        item.ownerToken = maskManagerToken(row.owner_token, admin);
        item.mine = mine || canViewOwners;
      }
      return item;
    });
    // 本页部落（含报名）：只属于本页，绝不涉及主页面或其他页面。
    const pageEntriesByClan = new Map();
    for (const clan of (clansByPage.get(page.id) || [])) {
      pageEntriesByClan.set(clan.id, entriesByClan.get(clan.id) || []);
    }
    const presentEntry = (entry) => {
      const value = { id: entry.id, text: entry.name };
      const mine = !!(device && entry.owner_token === device);
      if (canViewOwners) value.ownerToken = maskManagerToken(entry.owner_token, admin);
      else if (mine) value.ownerToken = device;
      return value;
    };
    const pageClans = locked ? [] : (clansByPage.get(page.id) || []).map(clan => {
      const entries = pageEntriesByClan.get(clan.id) || [];
      return {
        id: clan.id,
        name: clan.name,
        tag: clan.tag,
        rank: clan.rank,
        category: clan.category,
        capacity: clan.capacity,
        time: clan.time,
        requirement: clan.requirement,
        players: entries.filter(entry => entry.role === "main").map(presentEntry),
        subs: entries.filter(entry => entry.role !== "main").map(presentEntry)
      };
    });
    return {
      id: page.id,
      title: page.title,
      subtitle: locked ? "" : (page.subtitle || ""),
      icon: page.icon,
      access: page.access,
      locked,
      passwordEnabled: !!num(page.page_password_enabled),
      content: locked ? "" : page.content,
      formEnabled: !!page.form_enabled,
      submitAccess: page.submit_access,
      fields: locked ? [] : parsePageFields(page.fields),
      ranks: locked ? [] : parseRanks(page.rank_options),
      thOptions: locked ? [] : parseThOptions(page.th_options),
      // 本页字体（留空 = 跟随全站）。锁定页不返回，避免泄露页面自定义。
      fontFamily: locked ? "" : String(page.font_family || ""),
      fontScale: locked ? "" : String(page.font_scale || ""),
      // 本页文案：管理者可为本页自定义术语 / 文字（键 -> 文本）。锁定页不返回。
      texts: locked ? {} : parsePageTexts(page.texts),
      // 本页时区（留空 = 跟随站点，默认马来西亚）：锁定页不返回，避免泄露页面自定义。
      timezone: locked ? "" : String(page.timezone || ""),
      // 本页功能模块开关（联赛倒计时 / 部落战可开时间）：锁定页不返回。
      modules: locked ? {} : parseModules(page.modules),
      // 本页工作布局（显示哪些工作模块 + 本页自定义提醒）：锁定页不返回。
      worklayout: locked ? { modules: [], reminders: [] } : parseWorkLayout(page.worklayout),
      // 本页自定义模块（通用模块）：锁定页不返回，避免泄露页面自定义。
      blocks: locked ? [] : parsePageBlocks(page.blocks),
      // 管理员接管本页：由管理员直接管理、无需访问密码。仅站点级管理员可见其勾选状态。
      takeover: admin || managerPages.wildcard ? !!num(page.takeover) : false,
      canSubmit,
      canDelete: canManageItems,
      canEditItems: canManageItems,
      canManageRanks: canManageItems,
      canManageTh: canManageItems,
      // 本页部落管理权限：与本页其他管理能力一致——被分配到本页即拥有。
      canManageClans: canManageItems,
      canViewOwners,
      items,
      // 工作记录附带数据（财务 / 健康）：锁定页不返回，避免泄露。
      worklogData: locked ? {} : (worklogByPage.get(page.id) || {}),
      clans: pageClans
    };
  });
  const revRow = await first(db, "SELECT value FROM settings WHERE key = 'rev'");
  return { rev: Number.parseInt((revRow && revRow.value) || "0", 10), pages };
}

// 审计日志 payload 上限：完整数据（JSON）超过则截断，避免单条日志过大撑爆 D1。
// 说明：payload 用于「日后核对 / 找回数据」，是只增不改的历史快照。
const MAX_LOG_PAYLOAD = 40000;
// 把任意 payload 规整为可入库的字符串（对象/数组自动 JSON 化），超长截断，异常返回空串。
function clipLogPayload(payload) {
  if (payload == null || payload === "") return "";
  let text;
  try {
    text = typeof payload === "string" ? payload : JSON.stringify(payload);
  } catch (error) {
    return "";
  }
  if (!text) return "";
  return text.length > MAX_LOG_PAYLOAD ? text.slice(0, MAX_LOG_PAYLOAD) : text;
}
// 写一条审计日志。changes()>0 时才真正插入：保证「业务写入失败则不留日志」。
// payload：该次操作的完整数据（JSON 字符串或对象），供日后核对 / 找回数据。
function logStatement(db, type, clan, details, operator, token, time = Date.now(), payload = "") {
  return stmt(
    db,
    "INSERT INTO logs(time, type, clan, details, operator, token, payload) " +
      "SELECT ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0",
    time, type, clan, details, operator || "群友", token || "未知签名", clipLogPayload(payload)
  );
}

function revStatement(db) {
  return stmt(
    db,
    "UPDATE settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'rev' AND changes() > 0"
  );
}

async function saveChange(db, change, log) {
  const results = await batch(db, [change, log, revStatement(db)]);
  return results[0]?.meta?.changes || 0;
}

// 解析 settings.texts：返回「键 -> 覆盖文本」的对象，异常或空值一律回落为 {}。
function parseTexts(raw) {
  try {
    const value = JSON.parse(raw || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const clean = {};
    for (const [key, text] of Object.entries(value)) {
      if (typeof text === "string" && text) clean[String(key).slice(0, 60)] = text.slice(0, MAX_TEXT_VALUE);
    }
    return clean;
  } catch {
    return {};
  }
}

async function buildState(db, request) {
  const token = await adminToken(request, db);
  const device = deviceToken(request);
  // 命中的是管理员 → 全量；否则若为管理者且拥有「管理主界面部落」权限，也可看到归属。
  let manager = null;
  if (!token) {
    try { manager = await managerSession(request, db); } catch { manager = null; }
  }
  const canSeeOwners = !!token || !!(manager && managerPermissionsOf(manager).includes("manage_clans"));
  const [settings, clanRows, entryRows] = await Promise.all([
    all(db, "SELECT key, value FROM settings WHERE key IN ('mainTitle', 'subTitle', 'rankOptions', 'fontFamily', 'fontScale', 'texts', 'rev', 'mainLabel', 'mainContent', 'defaultPageId', 'selfServeEnabled', 'siteTimezone', 'mainModules', 'mainBlocks', 'menuConfig')"),
    all(db, "SELECT * FROM clans WHERE page_id = ? ORDER BY sort ASC", MAIN_PAGE_ID),
    all(db, "SELECT * FROM entries ORDER BY created_at ASC, id ASC")
  ]);
  const setting = Object.fromEntries(settings.map(row => [row.key, row.value]));
  const byClan = new Map();
  for (const entry of entryRows) {
    if (!byClan.has(entry.clan_id)) byClan.set(entry.clan_id, []);
    byClan.get(entry.clan_id).push(entry);
  }

  function presentEntry(entry) {
    const value = { id: entry.id, text: entry.name };
    if (canSeeOwners) {
      value.ownerToken = maskManagerToken(entry.owner_token, !!token);
    } else if (device && entry.owner_token === device) {
      value.ownerToken = device;
    }
    return value;
  }

  return {
    rev: Number.parseInt(setting.rev || "0", 10),
    meta: {
      mainTitle: setting.mainTitle || "",
      subTitle: setting.subTitle || "",
      mainLabel: setting.mainLabel || "",
      mainContent: setting.mainContent || "",
      fontFamily: setting.fontFamily || "",
      fontScale: setting.fontScale || "1",
      texts: parseTexts(setting.texts),
      // 站点默认时区（留空 = 默认马来西亚）：主界面与未单独设时区的页面都跟随时区。
      timezone: setting.siteTimezone || "",
      // 主界面功能模块开关（联赛倒计时 / 部落战可开时间）。
      mainModules: parseModules(setting.mainModules),
      // 主界面自定义模块（通用模块）：主界面可自由组合的模块，随云端同步。
      mainBlocks: parsePageBlocks(setting.mainBlocks)
    },
    // 自助建页开关（缺省视为开启）：管理员可一键关闭，访客端据此隐藏入口。
    selfServeEnabled: setting.selfServeEnabled !== "0",
    // 气泡菜单与权限配置（全站生效，随云端同步）：管理员配置每个功能项给哪些角色可见、归到哪组、排第几。
    menuConfig: parseMenuConfig(setting.menuConfig),
    defaultPageId: setting.defaultPageId || "",
    rankOptions: JSON.parse(setting.rankOptions || "[]"),
    clans: clanRows.map(clan => {
      const entries = byClan.get(clan.id) || [];
      return {
        id: clan.id,
        name: clan.name,
        tag: clan.tag,
        rank: clan.rank,
        category: clan.category,
        capacity: clan.capacity,
        time: clan.time,
        requirement: clan.requirement,
        players: entries.filter(entry => entry.role === "main").map(presentEntry),
        subs: entries.filter(entry => entry.role !== "main").map(presentEntry)
      };
    })
  };
}

function decodePathPart(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new HttpError(400, "invalid path");
  }
}

async function login(request, env) {
  const db = env.DB;
  const now = Date.now();
  if (await recordLoginAttempt(db, request, now) > 8) {
    return json({ error: "尝试次数过多，请稍后再试" }, 429);
  }

  const body = await readJson(request);
  const candidate = String(body.password || "");
  if (candidate.length > 128) {
    await recordLoginRecord(db, request, { kind: "admin", success: 0, detail: "密码错误" });
    return json({ error: "密码错误" }, 401);
  }
  if (!(await verifyCurrentAdminPassword(db, env, candidate))) {
    await recordLoginRecord(db, request, { kind: "admin", success: 0, detail: "密码错误" });
    return json({ error: "密码错误" }, 401);
  }
  const token = randomHex(24);
  const expiresAt = now + ADMIN_SESSION_MS;
  await stmt(db, "INSERT INTO sessions(token, created_at, expires_at) VALUES(?, ?, ?)")
    .bind(token, now, expiresAt).run();
  await recordLoginRecord(db, request, { kind: "admin", success: 1, detail: "管理员登录成功" });
  return json({ adminToken: token, expiresAt });
}

async function changeAdminPassword(request, env) {
  const db = env.DB;
  const token = await adminToken(request, db);
  if (!token) return json({ error: "没有操作权限" }, 403);
  if (typeof env.ADMIN_PASSWORD === "string" && env.ADMIN_PASSWORD) {
    return json({ error: "登录密码由 Cloudflare ADMIN_PASSWORD Secret 管理，请到 Cloudflare 控制台更新该 Secret" }, 409);
  }

  const body = await readJson(request);
  const oldPassword = String(body.oldPassword || "");
  const newPassword = String(body.newPassword || "");
  if (newPassword.length < 12 || newPassword.length > 128) {
    return json({ error: "新密码需为 12 至 128 个字符" }, 400);
  }
  if (!(await verifyCurrentAdminPassword(db, env, oldPassword))) {
    return json({ error: "当前密码不正确" }, 401);
  }

  const encoded = await hashPassword(newPassword, null, passwordIterations(env));
  await stmt(db, "INSERT INTO settings(key, value) VALUES('adminPasswordHash', ?) " +
    "ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(encoded).run();
  // Force other sessions to re-login with the new password.
  await stmt(db, "DELETE FROM sessions WHERE token <> ?").bind(token).run();
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// 管理者登录与自助账号管理
// ---------------------------------------------------------------------------

// 管理者用「用户名 + 密码」登录；成功后签发独立的 manager_sessions 令牌。
async function managerLogin(request, env) {
  const db = env.DB;
  const now = Date.now();
  if (await recordLoginAttempt(db, request, now) > 8) {
    return json({ error: "尝试次数过多，请稍后再试" }, 429);
  }
  const body = await readJson(request);
  const name = String(body.username || "").trim();
  const password = String(body.password || "");
  if (!name || name.length > MAX_MANAGER_NAME || password.length > MANAGER_PASSWORD_MAX) {
    await recordLoginRecord(db, request, { kind: "manager", success: 0, detail: "用户名或密码错误" });
    return json({ error: "用户名或密码错误" }, 401);
  }
  const row = await first(db, "SELECT * FROM managers WHERE name = ?", name);
  const ok = row ? await verifyPassword(password, row.password_hash) : false;
  if (!ok) {
    await recordLoginRecord(db, request, { kind: "manager", success: 0, detail: "用户名或密码错误" });
    return json({ error: "用户名或密码错误" }, 401);
  }
  // 被封禁的管理者：拒绝登入（用户名与密码同时作废，管理权限被收回）。
  if (num(row.disabled)) {
    await recordLoginRecord(db, request, { kind: "manager", success: 0, detail: `管理者「${row.name}」已被封禁` });
    return json({ error: "该账号已被停用" }, 403);
  }
  const token = randomHex(24);
  const expiresAt = now + ADMIN_SESSION_MS;
  await stmt(db, "INSERT INTO manager_sessions(token, manager_id, created_at, expires_at) VALUES(?, ?, ?, ?)")
    .bind(token, row.id, now, expiresAt).run();
  await recordLoginRecord(db, request, { kind: "manager", success: 1, detail: `管理者「${row.name}」登录成功` });
  return json({ managerToken: token, expiresAt, manager: managerSelfView(row) });
}

// 管理者修改自己的用户名 / 密码（改密码需先验证当前密码）。
async function updateManagerAccount(request, env) {
  const db = env.DB;
  const row = await managerSession(request, db);
  if (!row) return json({ error: "需要登录" }, 403);
  const body = await readJson(request);
  const oldPassword = String(body.oldPassword || "");
  if (!(await verifyPassword(oldPassword, row.password_hash))) {
    return json({ error: "当前密码不正确" }, 401);
  }
  const updates = [];
  const values = [];
  // 内置「管理员」：不可自行改名（名字固定），但可自行改密码。
  if (row.id !== SUPER_MANAGER_ID && Object.prototype.hasOwnProperty.call(body, "name")) {
    const name = String(body.name || "").trim().slice(0, MAX_MANAGER_NAME);
    if (!name) return json({ error: "用户名不能为空" }, 400);
    if (await first(db, "SELECT id FROM managers WHERE name = ? AND id <> ?", name, row.id)) {
      return json({ error: "该用户名已被占用" }, 409);
    }
    updates.push("name = ?");
    values.push(name);
  }
  let changedPassword = false;
  if (body.newPassword != null && String(body.newPassword)) {
    const newPassword = String(body.newPassword);
    if (newPassword.length < MANAGER_PASSWORD_MIN || newPassword.length > MANAGER_PASSWORD_MAX) {
      return json({ error: `密码需为 ${MANAGER_PASSWORD_MIN} 至 ${MANAGER_PASSWORD_MAX} 个字符` }, 400);
    }
    updates.push("password_hash = ?");
    values.push(await hashPassword(newPassword, null, passwordIterations(env)));
    updates.push("password_enc = ?");
    values.push(await encryptManagerPassword(db, newPassword));
    changedPassword = true;
  }
  if (!updates.length) return json({ error: "没有需要更新的内容" }, 400);
  updates.push("updated_at = ?");
  values.push(Date.now());
  values.push(row.id);
  await stmt(db, `UPDATE managers SET ${updates.join(", ")} WHERE id = ?`, ...values).run();
  // 改密码后让其「其他」会话失效，仅保留当前这次会话。
  if (changedPassword) {
    const match = /^Bearer (.+)$/.exec(request.headers.get("authorization") || "");
    await stmt(db, "DELETE FROM manager_sessions WHERE manager_id = ? AND token <> ?", row.id, match ? match[1] : "").run();
  }
  const fresh = await first(db, "SELECT * FROM managers WHERE id = ?", row.id);
  return json({ ok: true, manager: managerSelfView(fresh) });
}

// 管理员「管理者管理」：列出全部管理者（含其用户名、页面绑定与密码）。
async function listManagers(db) {
  await ensureSuperManager(db);
  let rows = [];
  try {
    rows = await all(db, "SELECT * FROM managers ORDER BY created_at ASC");
  } catch {
    rows = []; // 迁移未执行时返回空列表
  }
  const managers = [];
  for (const row of rows) {
    managers.push({
      id: row.id,
      name: row.name,
      password: await decryptManagerPassword(db, row.password_enc),
      tag: row.tag,
      permissions: managerPermissionsOf(row),
      pageIds: parseStringArray(row.page_ids),
      disabled: !!num(row.disabled),
      // 内置「管理员」：固定在列表首位显示，不可删除 / 封禁 / 改名（权限可勾选）。
      builtin: row.id === SUPER_MANAGER_ID,
      createdAt: formatDateTime(row.created_at)
    });
  }
  // 内置管理员排在列表最前，便于管理员一眼看到。
  managers.sort((a, b) => (a.builtin === b.builtin ? 0 : a.builtin ? -1 : 1));
  let pages = [];
  try {
    pages = await all(db, "SELECT id, title, access FROM custom_pages ORDER BY sort ASC, created_at ASC");
  } catch {
    pages = [];
  }
  return {
    managers,
    permissions: [...MANAGER_PERMISSIONS],
    defaults: DEFAULT_MANAGER_PERMISSIONS,
    pages: pages.map(page => ({ id: page.id, title: page.title, access: page.access }))
  };
}

async function createManager(request, env) {
  const db = env.DB;
  // 管理者数量不设上限：管理员可无限新增管理者账号。
  const body = await readJson(request);
  const password = String(body.password || "");
  if (password.length < MANAGER_PASSWORD_MIN || password.length > MANAGER_PASSWORD_MAX) {
    return json({ error: `密码需为 ${MANAGER_PASSWORD_MIN} 至 ${MANAGER_PASSWORD_MAX} 个字符` }, 400);
  }
  let name = String(body.name || "").trim().slice(0, MAX_MANAGER_NAME);
  if (!name) {
    name = await uniqueManagerName(db);
  } else if (await first(db, "SELECT id FROM managers WHERE name = ?", name)) {
    return json({ error: "该用户名已被占用" }, 409);
  }
  const permissions = body.permissions != null ? normalizeManagerPermissions(body.permissions) : [...DEFAULT_MANAGER_PERMISSIONS];
  const pageIds = normalizeManagerPageIds(body.pageIds, await currentPageIdSet(db));
  const id = `mgr_${randomHex(8)}`;
  const tag = `${MANAGER_TAG_PREFIX}${randomHex(3).toUpperCase()}`;
  const now = Date.now();
  const hash = await hashPassword(password, null, passwordIterations(env));
  const enc = await encryptManagerPassword(db, password);
  await batch(db, [
    stmt(
      db,
      "INSERT INTO managers(id, name, password_hash, password_enc, tag, permissions, page_ids, created_at, updated_at) " +
        "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)",
      id, name, hash, enc, tag, JSON.stringify(permissions), JSON.stringify(pageIds), now, now
    ),
    logStatement(db, "ADD", "管理者", `创建管理者「${name}」（${tag}）`, "管理员", ADMIN_LOG_TOKEN, Date.now(),
      JSON.stringify({ id, name, tag, permissions, pageIds }))
  ]);
  return json({ ok: true, id, name, tag, permissions, pageIds });
}

async function updateManager(request, env, managerId) {
  const db = env.DB;
  const row = await first(db, "SELECT * FROM managers WHERE id = ?", managerId);
  if (!row) return json({ error: "管理者不存在" }, 404);
  // 内置「管理员」：不可改名 / 不可封禁 / 不可改页面绑定（固定全部页面），但权限可勾选。
  const isSuper = managerId === SUPER_MANAGER_ID;
  const body = await readJson(request);
  const updates = [];
  const values = [];
  if (!isSuper && Object.prototype.hasOwnProperty.call(body, "name")) {
    const name = String(body.name || "").trim().slice(0, MAX_MANAGER_NAME);
    if (!name) return json({ error: "用户名不能为空" }, 400);
    if (await first(db, "SELECT id FROM managers WHERE name = ? AND id <> ?", name, managerId)) {
      return json({ error: "该用户名已被占用" }, 409);
    }
    updates.push("name = ?");
    values.push(name);
  }
  let invalidateSessions = false;
  if (body.password != null && String(body.password)) {
    const password = String(body.password);
    if (password.length < MANAGER_PASSWORD_MIN || password.length > MANAGER_PASSWORD_MAX) {
      return json({ error: `密码需为 ${MANAGER_PASSWORD_MIN} 至 ${MANAGER_PASSWORD_MAX} 个字符` }, 400);
    }
    updates.push("password_hash = ?");
    values.push(await hashPassword(password, null, passwordIterations(env)));
    updates.push("password_enc = ?");
    values.push(await encryptManagerPassword(db, password));
    invalidateSessions = true;
  }
  if (Object.prototype.hasOwnProperty.call(body, "permissions")) {
    updates.push("permissions = ?");
    values.push(JSON.stringify(normalizeManagerPermissions(body.permissions)));
  }
  if (isSuper) {
    // 固定绑定「全部页面（含以后新增的页面）」。
    updates.push("page_ids = ?");
    values.push(JSON.stringify([ALL_PAGES_WILDCARD]));
  } else if (Object.prototype.hasOwnProperty.call(body, "pageIds")) {
    updates.push("page_ids = ?");
    values.push(JSON.stringify(normalizeManagerPageIds(body.pageIds, await currentPageIdSet(db))));
  }
  let disabledChanged = null;
  if (!isSuper && Object.prototype.hasOwnProperty.call(body, "disabled")) {
    const disabled = body.disabled ? 1 : 0;
    updates.push("disabled = ?");
    values.push(disabled);
    disabledChanged = disabled;
  }
  if (!updates.length) return json({ error: "没有需要更新的内容" }, 400);
  updates.push("updated_at = ?");
  values.push(Date.now());
  values.push(managerId);
  await stmt(db, `UPDATE managers SET ${updates.join(", ")} WHERE id = ?`, ...values).run();
  if (invalidateSessions || disabledChanged === 1) {
    await stmt(db, "DELETE FROM manager_sessions WHERE manager_id = ?", managerId).run();
  }
  // 管理者的任何改动都留痕（含完整字段）：封禁 / 解封、改名、改权限、改绑定页面、重置密码等。
  const changedCols = updates.filter(u => !String(u).startsWith("updated_at")).map(u => String(u).split(" = ")[0]);
  if (changedCols.length) {
    const fresh = await first(db, "SELECT name, tag FROM managers WHERE id = ?", managerId);
    const label = fresh ? `${fresh.name}（${fresh.tag}）` : managerId;
    const detail = disabledChanged != null
      ? `${disabledChanged ? "封禁" : "解封"}管理者「${label}」`
      : `更新管理者「${label}」（${changedCols.join("、")}）`;
    await logStatement(
      db, "EDIT", "管理者", detail, "管理员", ADMIN_LOG_TOKEN, Date.now(),
      JSON.stringify({ id: managerId, changed: changedCols, disabled: disabledChanged })
    ).run();
  }
  return json({ ok: true });
}

async function deleteManager(db, managerId) {
  if (managerId === SUPER_MANAGER_ID) {
    return json({ error: "内置「管理员」不可删除" }, 400);
  }
  const row = await first(db, "SELECT * FROM managers WHERE id = ?", managerId);
  if (!row) return json({ error: "管理者不存在" }, 404);
  await batch(db, [
    stmt(db, "DELETE FROM manager_sessions WHERE manager_id = ?", managerId),
    stmt(db, "DELETE FROM managers WHERE id = ?", managerId),
    logStatement(db, "REMOVE", "管理者", `删除管理者「${row.name}」（${row.tag}）`, "管理员", ADMIN_LOG_TOKEN, Date.now(),
      JSON.stringify({ id: row.id, name: row.name, tag: row.tag }))
  ]);
  return json({ ok: true });
}


// —— 政府援助 / 新闻情报抓取（服务端）——
// 前端受同源策略限制无法直接抓取政府网站，改由 Worker 服务端抓取公开新闻源（Google News RSS），
// 按关键词筛选后返回给前端「刷新」按钮并入本机情报列表。抓取失败时返回空列表，不影响页面。
const AID_FEED_QUERIES = [
  "bantuan tunai Malaysia STR SARA",
  "bantuan Sarawak BKSS SKAS",
  "bantuan perumahan rumah Malaysia",
  "bantuan kerajaan Malaysia terkini",
  "Malaysia government aid assistance B40"
];
const AID_FEED_KEYWORDS = [
  "bantuan", "aid", "subsidi", "subsidy", "str", "sara", "bkss", "skas", "rumah", "house",
  "housing", "perumahan", "sewa", "rent", "jkm", "perkeso", "zakat", "welfare", "kebajikan",
  "sarawak", "insentif", "incentive", "voucher", "peka", "mysalam"
];
let aidFeedCache = { at: 0, items: [] };
const AID_FEED_TTL_MS = 30 * 60 * 1000;

function decodeXmlEntities(s) {
  return String(s == null ? "" : s)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

async function fetchAidFeed() {
  if (aidFeedCache.items.length && Date.now() - aidFeedCache.at < AID_FEED_TTL_MS) {
    return aidFeedCache.items;
  }
  const out = [];
  const seen = new Set();
  for (const query of AID_FEED_QUERIES) {
    const feedUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=ms-MY&gl=MY&ceid=MY:ms";
    try {
      const res = await fetch(feedUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; coc-cwl-aid-feed/1.0)" } });
      if (!res.ok) continue;
      const xml = await res.text();
      for (const raw of xml.split("<item>").slice(1)) {
        const item = raw.split("</item>")[0];
        if (out.length >= 40) break;
        const title = decodeXmlEntities((/<title>([\s\S]*?)<\/title>/.exec(item) || [])[1]).trim();
        const link = ((/<link>([\s\S]*?)<\/link>/.exec(item) || [])[1] || "").trim();
        const pubDate = ((/<pubDate>([\s\S]*?)<\/pubDate>/.exec(item) || [])[1] || "").trim();
        const source = decodeXmlEntities((/<source[^>]*>([\s\S]*?)<\/source>/.exec(item) || [])[1]).trim();
        if (!title || !link) continue;
        const key = link.replace(/\?.*$/, "");
        if (seen.has(key)) continue;
        if (!AID_FEED_KEYWORDS.some(k => title.toLowerCase().includes(k))) continue;
        seen.add(key);
        const t = Date.parse(pubDate);
        out.push({
          title: title.slice(0, 200),
          url: link,
          date: isFinite(t) ? new Date(t).toISOString().slice(0, 10) : "",
          source: source || "Google News"
        });
      }
    } catch (error) {
      console.warn("fetchAidFeed source failed:", error && error.message);
    }
    if (out.length >= 40) break;
  }
  out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const items = out.slice(0, 30);
  aidFeedCache = { at: Date.now(), items };
  return items;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const db = env.DB;
  await ensureSchema(db);

  if (path === "/api/device") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const rate = await checkRateLimit(db, request, "device", DEVICE_RATE_LIMIT, DEVICE_RATE_WINDOW_MS);
    if (rate.exceeded) return json({ error: "请求过于频繁，请稍后再试" }, 429);
    const token = `#U-${randomHex(8).toUpperCase()}`;
    // 记录签发过的令牌，报名/修改时据此校验，杜绝伪造令牌制造垃圾数据。
    try { await registerDeviceToken(db, token); }
    catch (error) { console.warn("registerDeviceToken failed:", error && error.message); }
    // 记录一次「访客首次访问本站并领取令牌」。
    await recordLoginRecord(db, request, { kind: "visitor", success: 1, detail: `领取设备令牌 ${token}`, token });
    return json({ deviceToken: token });
  }

  // 每次打开页面都会调用：把「设备令牌 → 身份」与访问行为记入登入记录，
  // 让管理员能看到谁在什么时候访问、对应哪个设备令牌（旧实现只记录首次领取令牌）。
  if (path === "/api/visit") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const rate = await checkRateLimit(db, request, "visit", VISIT_RATE_LIMIT, VISIT_RATE_WINDOW_MS);
    if (rate.exceeded) return json({ ok: false, error: "请求过于频繁，请稍后再试" }, 429);
    const admin = await adminToken(request, db);
    const device = await validDeviceToken(db, request);
    const detail = admin
      ? `管理员会话访问本站${device ? `（设备 ${device}）` : ""}`
      : device
        ? `访客访问本站（设备 ${device}）`
        : "访客访问本站（未携带设备令牌）";
    await recordLoginRecord(db, request, {
      kind: "visitor",
      success: 1,
      detail,
      token: device || ""
    });
    return json({ ok: true });
  }

  // 天气 / 空气质量（服务端代取 Open-Meteo）：供顶部温度与「今日重点提醒」使用。
  // lat / lon 可选，缺省为诗巫 Sibu。做数值范围校验，避免被当作任意请求转发。
  if (path === "/api/weather") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const rate = await checkRateLimit(db, request, "weather", WEATHER_RATE_LIMIT, WEATHER_RATE_WINDOW_MS);
    if (rate.exceeded) return json({ error: "请求过于频繁，请稍后再试" }, 429);
    const latParam = url.searchParams.get("lat");
    const lonParam = url.searchParams.get("lon");
    const latRaw = latParam === null ? NaN : Number(latParam);
    const lonRaw = lonParam === null ? NaN : Number(lonParam);
    const lat = Number.isFinite(latRaw) && Math.abs(latRaw) <= 90 ? latRaw : WEATHER_DEFAULT_LAT;
    const lon = Number.isFinite(lonRaw) && Math.abs(lonRaw) <= 180 ? lonRaw : WEATHER_DEFAULT_LON;
    try {
      return json(await fetchWeatherBundle(lat, lon));
    } catch (error) {
      console.warn("weather fetch failed:", error && error.message);
      return json({ error: "暂时无法获取天气数据，请稍后再试" }, 502);
    }
  }

  if (path === "/api/admin/setup/status") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const configured = await adminPasswordConfigured(db, env);
    return json({
      available: !configured,
      tokenRequired: !configured
    });
  }

  if (path === "/api/admin/setup") {
    if (method !== "POST") return json({ error: "method" }, 405);
    return setupAdminPassword(request, env);
  }

  if (path === "/api/admin/login") {
    if (method !== "POST") return json({ error: "method" }, 405);
    return login(request, env);
  }

  if (path === "/api/admin/check") {
    if (method !== "GET") return json({ error: "method" }, 405);
    return json({ ok: !!(await adminToken(request, db)) });
  }

  if (path === "/api/admin/logout") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const token = await adminToken(request, db);
    if (token) await stmt(db, "DELETE FROM sessions WHERE token = ?").bind(token).run();
    return json({ ok: true });
  }

  if (path === "/api/admin/password") {
    if (method !== "PUT") return json({ error: "method" }, 405);
    return changeAdminPassword(request, env);
  }

  // -------------------------------------------------------------------------
  // 管理者：独立登录入口，与管理员会话完全隔离。
  // -------------------------------------------------------------------------
  if (path === "/api/manager/login") {
    if (method !== "POST") return json({ error: "method" }, 405);
    return managerLogin(request, env);
  }

  if (path === "/api/manager/check") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const row = await managerSession(request, db);
    return json({ ok: !!row, manager: row ? managerSelfView(row) : null });
  }

  if (path === "/api/manager/logout") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const match = /^Bearer (.+)$/.exec(request.headers.get("authorization") || "");
    if (match) await stmt(db, "DELETE FROM manager_sessions WHERE token = ?").bind(match[1]).run();
    return json({ ok: true });
  }

  // 管理者修改自己的用户名 / 密码（改密码需先验证当前密码）。
  if (path === "/api/manager/account") {
    if (method !== "PUT") return json({ error: "method" }, 405);
    return updateManagerAccount(request, env);
  }

  // 管理员的「管理者管理」：查看/新增/编辑/删除管理者（含其用户名、密码、绑定页面与权限）。
  const managerAdminMatch = /^\/api\/admin\/managers(?:\/([^/]+))?$/.exec(path);
  if (managerAdminMatch) {
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    const managerId = managerAdminMatch[1] ? decodePathPart(managerAdminMatch[1]) : null;
    if (method === "GET" && !managerId) return json(await listManagers(db));
    if (method === "POST" && !managerId) return createManager(request, env);
    if (method === "PUT" && managerId) return updateManager(request, env, managerId);
    if (method === "DELETE" && managerId) return deleteManager(db, managerId);
    return json({ error: "method" }, 405);
  }

  // 采集 App 签名密钥保险箱（仅管理员）：查看 / 保存 / 清除。
  if (path === "/api/admin/signing-key") {
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    if (method === "GET") {
      const row = await first(db, "SELECT value FROM settings WHERE key = ?", SIGNING_VAULT_SETTING_KEY);
      const vault = row ? await decryptSigningVault(db, row.value) : null;
      if (!vault) return json({ configured: false });
      return json({
        configured: true,
        keyAlias: String(vault.keyAlias || "galcollector"),
        storePassword: String(vault.storePassword || ""),
        keyPassword: String(vault.keyPassword || ""),
        keystoreBase64: String(vault.keystoreBase64 || ""),
        updatedAt: Number(vault.updatedAt) || 0
      });
    }
    if (method === "PUT" || method === "POST") {
      const body = await readJson(request);
      const keystoreBase64 = String(body.keystoreBase64 || "").replace(/\s+/g, "");
      if (!keystoreBase64) return json({ error: "缺少密钥内容（keystoreBase64）" }, 400);
      if (!/^[A-Za-z0-9+/]+=*$/.test(keystoreBase64)) return json({ error: "密钥内容不是合法的 base64" }, 400);
      if (keystoreBase64.length > 256 * 1024) return json({ error: "密钥内容过大" }, 400);
      const vault = {
        keyAlias: String(body.keyAlias || "galcollector").trim().slice(0, 80) || "galcollector",
        storePassword: String(body.storePassword || "").slice(0, 200),
        keyPassword: String(body.keyPassword || body.storePassword || "").slice(0, 200),
        keystoreBase64,
        updatedAt: Date.now()
      };
      await batch(db, [
        stmt(db, "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          SIGNING_VAULT_SETTING_KEY, await encryptSigningVault(db, vault)),
        logStatement(db, "EDIT", "全局设置", "更新采集 App 签名密钥（保险箱）", op.name, op.token)
      ]);
      return json({ ok: true });
    }
    if (method === "DELETE") {
      await batch(db, [
        stmt(db, "DELETE FROM settings WHERE key = ?", SIGNING_VAULT_SETTING_KEY),
        logStatement(db, "REMOVE", "全局设置", "清除采集 App 签名密钥（保险箱）", op.name, op.token)
      ]);
      return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }

  // 管理员诊断接口：返回所有报名的原始归属信息，用于排查"绑定数据丢失"问题
  if (path === "/api/admin/diagnose") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    const entries = await all(db, `
      SELECT e.id, e.clan_id, c.name AS clan_name, e.role, e.name, e.owner_token, e.created_at
      FROM entries e LEFT JOIN clans c ON e.clan_id = c.id
      ORDER BY e.created_at ASC
    `);
    const presetCount = entries.filter(e => e.owner_token === "#SYS_PRESET").length;
    const realCount = entries.filter(e => e.owner_token && e.owner_token !== "#SYS_PRESET").length;
    const unknownCount = entries.filter(e => !e.owner_token).length;
    const uniqueTokens = new Set(entries.map(e => e.owner_token).filter(t => t && t !== "#SYS_PRESET"));
    return json({
      total: entries.length,
      preset: presetCount,
      real: realCount,
      unknown: unknownCount,
      uniqueUsers: uniqueTokens.size,
      entries: entries.map(e => ({
        id: e.id, clan: e.clan_name || e.clan_id, role: e.role,
        name: e.name, ownerToken: e.owner_token || null,
        createdAt: formatDateTime(e.created_at)
      }))
    });
  }

  // 管理员「存储容量」面板：查看实时用量、服务器额度、告警与上次清理结果。
  if (path === "/api/admin/storage") {
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    if (method === "GET") return json(await storageStats(db, env));
    if (method === "PUT") {
      // 允许管理员把额度改成「服务器实际给的容量」（MB）。
      const body = await readJson(request);
      const mb = Number.parseFloat(body.limitMB);
      if (!Number.isFinite(mb) || mb < 1 || mb > 102400) {
        return json({ error: "容量上限需为 1 至 102400 之间的数字（MB）" }, 400);
      }
      const bytes = Math.round(mb * 1024 * 1024);
      await stmt(
        db,
        "INSERT INTO settings(key, value) VALUES('storageLimitBytes', ?) " +
          "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        String(bytes)
      ).run();
      return json({ ok: true, limitBytes: bytes });
    }
    return json({ error: "method" }, 405);
  }

  // 管理员手动触发一次容量清理，返回本次清理报告。
  if (path === "/api/admin/storage/prune") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    const cleaned = await cleanupTransient(db);
    const report = await pruneStorage(db, env);
    return json({ ok: true, report, cleaned, stats: await storageStats(db, env) });
  }

  // 管理员查看「登入记录」：全部管理员登录（成功/失败）与访客访问本站的情况。
  if (path === "/api/admin/login-records") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    let rows = [];
    try {
      rows = await all(
        db,
        "SELECT time, kind, success, ip, user_agent, detail, token FROM login_records ORDER BY id DESC LIMIT ?",
        LOGIN_RECORD_MAX_ROWS
      );
    } catch (error) {
      // 0004 迁移尚未执行时表不存在：返回空列表而不是报错。
      rows = [];
    }
    // 汇总统计（基于最近 LOGIN_RECORD_MAX_ROWS 条记录）。
    const adminRows = rows.filter(row => row.kind === "admin");
    const managerRows = rows.filter(row => row.kind === "manager");
    const visitorRows = rows.filter(row => row.kind !== "admin" && row.kind !== "manager");
    const summary = {
      adminTotal: adminRows.length,
      adminSuccess: adminRows.filter(row => row.success).length,
      adminFailed: adminRows.filter(row => !row.success).length,
      managerTotal: managerRows.length,
      managerSuccess: managerRows.filter(row => row.success).length,
      managerFailed: managerRows.filter(row => !row.success).length,
      visitorTotal: visitorRows.length,
      uniqueVisitorIps: new Set(visitorRows.map(row => row.ip)).size,
      uniqueDevices: new Set(visitorRows.map(row => row.token).filter(Boolean)).size
    };
    const normalizeKind = kind => (kind === "admin" || kind === "manager" ? kind : "visitor");
    return json({
      summary,
      records: rows.map(row => ({
        time: formatDateTime(row.time),
        kind: normalizeKind(row.kind),
        success: !!row.success,
        ip: row.ip,
        userAgent: row.user_agent,
        detail: row.detail,
        token: row.token || ""
      }))
    });
  }

  if (path === "/api/state") {
    if (method !== "GET") return json({ error: "method" }, 405);
    const currentRev = Number.parseInt((await first(db, "SELECT value FROM settings WHERE key = 'rev'"))?.value || "0", 10);
    const clientRev = url.searchParams.get("rev");
    const forceFull = url.searchParams.get("full") === "1";
    if (!forceFull && clientRev !== null && Number.parseInt(clientRev, 10) === currentRev) {
      return json({ rev: currentRev, unchanged: true });
    }
    return json(await buildState(db, request));
  }

  // 自定义页面清单 / 新建（主界面之外可无限新增页面）。
  if (path === "/api/pages") {
    if (method === "GET") {
      const currentRev = Number.parseInt((await first(db, "SELECT value FROM settings WHERE key = 'rev'"))?.value || "0", 10);
      const clientRev = url.searchParams.get("rev");
      if (clientRev !== null && Number.parseInt(clientRev, 10) === currentRev) {
        return json({ rev: currentRev, unchanged: true });
      }
      return json(await buildPagesPayload(db, {
        admin: !!(await adminToken(request, db)),
        device: deviceToken(request),
        manager: await managerSession(request, db),
        unlockTokens: pageUnlockTokens(request)
      }));
    }
    if (method === "POST") {
      // 新建页面：管理员或管理员（持有「全部页面」通配）。
      const op = await siteOperator(request, db);
      if (!op) return json({ error: "没有操作权限" }, 403);
      const body = await readJson(request);
      const page = normalizePageInput(body, null);
      if (page.error) return json({ error: page.error }, 400);
      // 页面完全独立：新建页面默认「复制一份」当前全局段位库与主界面本数，作为该页面自己的起点。
      // 未显式传入时才会复制，之后各页的段位/本数互不影响，主页面也不会被改动。
      if (!page.ranks.length) {
        try {
          const rankRow = await first(db, "SELECT value FROM settings WHERE key = 'rankOptions'");
          page.ranks = parseRanks(rankRow && rankRow.value);
        } catch (error) { /* 段位库读取失败时留空，页面仍可自行添加 */ }
      }
      if (!page.thOptions.length) page.thOptions = DEFAULT_PAGE_TH_OPTIONS.slice();
      const pw = await resolvePagePassword(env, body, null);
      if (pw.error) return json({ error: pw.error }, 400);
      // 管理员接管本页：无需访问密码，强制关闭密码设置。
      if (page.takeover) { pw.enabled = false; pw.hash = ""; }
      // 页面数量不设上限：管理员可无限新增自定义页面。
      const id = `page_${randomHex(8)}`;
      const sortRow = await first(db, "SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM custom_pages");
      await batch(db, [
        stmt(
          db,
          "INSERT INTO custom_pages(id, sort, title, subtitle, icon, access, content, form_enabled, fields, submit_access, page_password_enabled, page_password_hash, rank_options, th_options, font_family, font_scale, texts, timezone, modules, worklayout, blocks, takeover, created_at) " +
            "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          id, Number(sortRow.next) || 0, page.title, page.subtitle, page.icon, page.access, page.content,
          page.formEnabled ? 1 : 0, JSON.stringify(page.fields), page.submitAccess,
          pw.enabled ? 1 : 0, pw.hash, JSON.stringify(page.ranks), JSON.stringify(page.thOptions),
          page.fontFamily, page.fontScale, JSON.stringify(page.texts), page.timezone, JSON.stringify(page.modules),
          JSON.stringify(page.worklayout), JSON.stringify(page.blocks), page.takeover ? 1 : 0, Date.now()
        ),
        logStatement(db, "ADD", "自定义页面", `新增页面：${page.title}（${page.access === "public" ? "公开" : "仅管理员"}）`, op.name, op.token, Date.now(),
          JSON.stringify({ id, title: page.title, access: page.access, formEnabled: page.formEnabled, submitAccess: page.submitAccess, fields: page.fields, texts: page.texts, modules: page.modules, worklayout: page.worklayout, blockCount: Array.isArray(page.blocks) ? page.blocks.length : 0 })),
        revStatement(db)
      ]);
      return json({ ok: true, id });
    }
    return json({ error: "method" }, 405);
  }

  // 自助建页：任何人可为自己创建一个页面，并自动获得该页面的管理者账号（用户名 + 密码）。
  // 不设页面数 / 管理者数上限（人数不限），只做 IP 限流防刷；管理员可在「页面管理」里一键关闭。
  if (path === "/api/pages/self-serve") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const flag = await first(db, "SELECT value FROM settings WHERE key = ?", SELF_SERVE_SETTING_KEY);
    if (flag && flag.value === "0") return json({ error: "自助建页已暂停，请稍后再试" }, 403);
    const rate = await checkRateLimit(db, request, "selfserve", SELF_SERVE_RATE_LIMIT, SELF_SERVE_RATE_WINDOW_MS);
    if (rate.exceeded) return json({ error: "今天创建页面的次数已达上限，请明天再试" }, 429);
    const body = await readJson(request);
    const password = String(body.managerPassword || "");
    if (password.length < MANAGER_PASSWORD_MIN || password.length > MANAGER_PASSWORD_MAX) {
      return json({ error: `登录密码需为 ${MANAGER_PASSWORD_MIN} 至 ${MANAGER_PASSWORD_MAX} 个字符` }, 400);
    }
    // 自助创建的页面一律「公开」，避免误设为仅管理员后自己（非管理员身份）也看不到。
    const page = normalizePageInput(Object.assign({}, body, { access: "public" }), null);
    if (page.error) return json({ error: page.error }, 400);
    // 未自选段位 / 本数时，默认复制一份全局段位库与主界面本数，作为本页起点。
    if (!page.ranks.length) {
      try {
        const rankRow = await first(db, "SELECT value FROM settings WHERE key = 'rankOptions'");
        page.ranks = parseRanks(rankRow && rankRow.value);
      } catch (error) { /* 段位库读取失败时留空，页面仍可自行添加 */ }
    }
    if (!page.thOptions.length) page.thOptions = DEFAULT_PAGE_TH_OPTIONS.slice();
    let managerName = String(body.managerName || "").trim().slice(0, MAX_MANAGER_NAME);
    if (managerName && await first(db, "SELECT id FROM managers WHERE name = ?", managerName)) {
      return json({ error: "该用户名已被占用，请换一个" }, 409);
    }
    if (!managerName) managerName = await uniqueManagerName(db);
    const now = Date.now();
    const id = `page_${randomHex(8)}`;
    const managerId = `mgr_${randomHex(8)}`;
    const tag = `${MANAGER_TAG_PREFIX}${randomHex(3).toUpperCase()}`;
    const sortRow = await first(db, "SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM custom_pages");
    const hash = await hashPassword(password, null, passwordIterations(env));
    const enc = await encryptManagerPassword(db, password);
    const sessionToken = randomHex(24);
    await batch(db, [
      stmt(
        db,
        "INSERT INTO custom_pages(id, sort, title, subtitle, icon, access, content, form_enabled, fields, submit_access, page_password_enabled, page_password_hash, rank_options, th_options, font_family, font_scale, texts, timezone, modules, worklayout, blocks, created_at) " +
          "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        id, Number(sortRow.next) || 0, page.title, page.subtitle, page.icon, page.access, page.content,
        page.formEnabled ? 1 : 0, JSON.stringify(page.fields), page.submitAccess,
        JSON.stringify(page.ranks), JSON.stringify(page.thOptions), page.fontFamily, page.fontScale, JSON.stringify(page.texts), page.timezone, JSON.stringify(page.modules), JSON.stringify(page.worklayout), JSON.stringify(page.blocks), now
      ),
      stmt(
        db,
        "INSERT INTO managers(id, name, password_hash, password_enc, tag, permissions, page_ids, created_at, updated_at) " +
          "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)",
        managerId, managerName, hash, enc, tag, JSON.stringify(DEFAULT_MANAGER_PERMISSIONS), JSON.stringify([id]), now, now
      ),
      stmt(db, "INSERT INTO manager_sessions(token, manager_id, created_at, expires_at) VALUES(?, ?, ?, ?)",
        sessionToken, managerId, now, now + ADMIN_SESSION_MS),
      stmt(db, "INSERT INTO logs(time, type, clan, details, operator, token, payload) VALUES(?, 'ADD', '自定义页面', ?, '管理者', ?, ?)",
        now, `自助创建页面：${page.title}`, tag,
        JSON.stringify({ id, title: page.title, access: page.access, formEnabled: page.formEnabled, submitAccess: page.submitAccess, fields: page.fields })),
      stmt(db, "INSERT INTO logs(time, type, clan, details, operator, token, payload) VALUES(?, 'ADD', '管理者', ?, '访客', ?, ?)",
        now, `自助注册管理者「${managerName}」（${tag}）`, "自助建页",
        JSON.stringify({ id: managerId, name: managerName, tag, permissions: DEFAULT_MANAGER_PERMISSIONS, pageIds: [id] })),
      revStatement(db)
    ]);
    await recordLoginRecord(db, request, { kind: "manager", success: 1, detail: `自助创建页面「${page.title}」并注册管理者「${managerName}」` });
    return json({
      ok: true,
      pageId: id,
      pageTitle: page.title,
      managerName,
      managerToken: sessionToken,
      manager: { id: managerId, name: managerName, permissions: DEFAULT_MANAGER_PERMISSIONS, pageIds: [id] }
    });
  }

  // 工作记录：一键创建 / 打开内置「工作记录」页（保留 id = worklog）。
  // 仅站点级操作者可创建；已存在则直接返回，前端据此进入该页。
  if (path === "/api/worklog/ensure") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    const existing = await first(db, "SELECT id FROM custom_pages WHERE id = ?", WORKLOG_PAGE_ID);
    if (existing) return json({ ok: true, id: WORKLOG_PAGE_ID, created: false });
    const sortRow = await first(db, "SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM custom_pages");
    await batch(db, [
      stmt(
        db,
        "INSERT INTO custom_pages(id, sort, title, subtitle, icon, access, content, form_enabled, fields, submit_access, page_password_enabled, page_password_hash, rank_options, th_options, font_family, font_scale, texts, timezone, modules, worklayout, blocks, created_at) " +
          "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', '[]', '[]', '', '', '{}', '', '{}', '{}', '[]', ?)",
        WORKLOG_PAGE_ID, Number(sortRow.next) || 0, "工作记录", "", "fa-motorcycle", "admin", "",
        1, JSON.stringify(WORKLOG_FIELDS), "admin", Date.now()
      ),
      logStatement(db, "ADD", "自定义页面", "创建工作记录页", op.name, op.token, Date.now(),
        JSON.stringify({ id: WORKLOG_PAGE_ID, title: "工作记录", fields: WORKLOG_FIELDS })),
      revStatement(db)
    ]);
    return json({ ok: true, id: WORKLOG_PAGE_ID, created: true });
  }

  // 欠钱记录：一键创建 / 打开内置「欠钱记录」页（保留 id = debtlog）。
  // 仅站点级操作者可创建；已存在则直接返回，前端据此进入该页。
  if (path === "/api/debtlog/ensure") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const op = await siteOperator(request, db);
    if (!op) return json({ error: "没有操作权限" }, 403);
    const existing = await first(db, "SELECT id FROM custom_pages WHERE id = ?", DEBTLOG_PAGE_ID);
    if (existing) return json({ ok: true, id: DEBTLOG_PAGE_ID, created: false });
    const sortRow = await first(db, "SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM custom_pages");
    await batch(db, [
      stmt(
        db,
        "INSERT INTO custom_pages(id, sort, title, subtitle, icon, access, content, form_enabled, fields, submit_access, page_password_enabled, page_password_hash, rank_options, th_options, font_family, font_scale, texts, timezone, modules, worklayout, blocks, created_at) " +
          "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', '[]', '[]', '', '', '{}', '', '{}', '{}', '[]', ?)",
        DEBTLOG_PAGE_ID, Number(sortRow.next) || 0, "欠钱记录", "", "fa-hand-holding-dollar", "admin", "",
        1, JSON.stringify(DEBTLOG_FIELDS), "admin", Date.now()
      ),
      logStatement(db, "ADD", "自定义页面", "创建欠钱记录页", op.name, op.token, Date.now(),
        JSON.stringify({ id: DEBTLOG_PAGE_ID, title: "欠钱记录", fields: DEBTLOG_FIELDS })),
      revStatement(db)
    ]);
    return json({ ok: true, id: DEBTLOG_PAGE_ID, created: true });
  }

  // 工作记录：抓取最新政府援助 / 相关新闻情报（前端「刷新」按钮调用）。
  // 由服务端抓公开新闻源，结果缓存 30 分钟避免高频抓取；任何失败都返回空列表，不影响前端。
  if (path === "/api/worklog/aid-feed") {
    if (method !== "GET" && method !== "POST") return json({ error: "method" }, 405);
    const rate = await checkRateLimit(db, request, "aidfeed", 10, 10 * 60 * 1000);
    if (rate.exceeded) return json({ ok: false, error: "刷新太频繁，请稍后再试" }, 429);
    let items = [];
    try { items = await fetchAidFeed(); }
    catch (error) { console.warn("aid-feed failed:", error && error.message); }
    return json({ ok: true, items, updatedAt: Date.now() });
  }

  // 工作记录附带数据（手动开销 / 固定开销 / 储蓄目标 / 存款债务 / 大件目标 / 身体档案 / 睡眠 / 月度目标）。
  // 数据按页面存服务端，跨设备共用同一份（解决「后来补录的数据只在本机、换设备就丢」的问题）。
  // 每次写入都会写入审计日志（谁、何时、增 / 改 / 删了什么），满足「全部改动都要留痕」。
  const pageWorklogMatch = /^\/api\/pages\/([^/]+)\/worklog$/.exec(path);
  if (pageWorklogMatch) {
    if (method !== "PUT") return json({ error: "method" }, 405);
    const pageId = decodePathPart(pageWorklogMatch[1]);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    const admin = !!(await adminToken(request, db));
    const manager = admin ? null : await managerSession(request, db);
    const assigned = !!manager && managerHasPage(manager, pageId);
    const device = await validDeviceToken(db, request);
    if (!admin && !assigned && !(page.access === "public" && device)) {
      return json({ error: "没有操作权限" }, 403);
    }
    const actor = admin
      ? { name: "管理员", token: ADMIN_LOG_TOKEN }
      : assigned
        ? { name: manager.tag || "管理者", token: manager.tag || manager.id }
        : { name: "访客", token: device || "未知签名" };
    const body = await readJson(request);
    const kind = String(body.kind || "");
    if (!Object.prototype.hasOwnProperty.call(WORKLOG_DATA_KINDS, kind)) {
      return json({ error: "未知的数据类型" }, 400);
    }
    const serialized = sanitizeWorklogData(kind, body.value);
    if (serialized == null) return json({ error: "数据过大或格式不正确" }, 400);
    const actionLabels = { add: "新增", remove: "删除", update: "修改", migrate: "迁移本机旧数据", set: "保存" };
    const actionLabel = actionLabels[String(body.action)] || "保存";
    const note = String(body.note || "").slice(0, 80);
    const detail = `${actionLabel}${WORKLOG_DATA_KINDS[kind]}${note ? `：${note}` : ""}`;
    await batch(db, [
      stmt(
        db,
        "INSERT INTO worklog_data(page_id, kind, data, updated_at) VALUES(?, ?, ?, ?) " +
          "ON CONFLICT(page_id, kind) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
        pageId, kind, serialized, Date.now()
      ),
      // 审计日志：记录动作 + 该类型的完整数据（供日后核对 / 找回）。
      logStatement(
        db, "WORKLOG", `页面：${page.title}`, detail,
        actor.name, actor.token, Date.now(),
        JSON.stringify({ kind, action: String(body.action || "set"), value: body.value })
      ),
      revStatement(db)
    ]);
    return json({ ok: true });
  }

  // 页面内数据填报（报名 / 填报表 / 记录游玩状态等）。
  const pageItemsMatch = /^\/api\/pages\/([^/]+)\/items(?:\/([^/]+))?$/.exec(path);
  if (pageItemsMatch) {
    const pageId = decodePathPart(pageItemsMatch[1]);
    const itemId = pageItemsMatch[2] ? decodePathPart(pageItemsMatch[2]) : null;
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    const admin = !!(await adminToken(request, db));
    const manager = admin ? null : await managerSession(request, db);
    const managerPerms = manager ? managerPermissionsOf(manager) : [];
    const assigned = !!manager && managerHasPage(manager, pageId);
    const managerCanSubmit = assigned && managerPerms.includes("submit");
    const managerCanManage = assigned && managerPerms.includes("manage_items");
    // 操作者身份（用于审计留痕）：管理员 > 该页管理者 > 持有效设备令牌的访客。
    const itemDevice = await validDeviceToken(db, request);
    const itemActor = admin
      ? { name: "管理员", token: ADMIN_LOG_TOKEN }
      : assigned
        ? { name: manager.tag || "管理者", token: manager.tag || manager.id }
        : { name: "访客", token: itemDevice || "未知签名" };
    // 本页字段定义（用于把记录内容转成「字段名：值」的审计摘要）。
    const pageFieldDefs = parsePageFields(page.fields);
    const fieldLabelOf = (key) => {
      const def = pageFieldDefs.find(f => f && f.key === key);
      return (def && def.label) || key;
    };
    // 把一条记录的全部非空字段转成审计摘要（字段名：值，逗号分隔），尽量完整以便日后核对 / 找回。
    const summarizeItem = (obj) => Object.entries(obj || {})
      .map(([key, value]) => [fieldLabelOf(key), String(value == null ? "" : value).trim()])
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}：${value}`)
      .join('，')
      .slice(0, 300);

    if (method === "POST" && !itemId) {
      if (page.access === "admin" && !admin && !assigned) return json({ error: "没有操作权限" }, 403);
      const allowed = admin || managerCanSubmit || (page.access === "public" && page.submit_access === "public");
      if (!page.form_enabled || !allowed) {
        return json({ error: "该页面未开放填报" }, 403);
      }
      const rate = await checkRateLimit(db, request, "pageitem", SIGNUP_RATE_LIMIT, SIGNUP_RATE_WINDOW_MS);
      if (rate.exceeded) return json({ error: "提交过于频繁，请稍后再试" }, 429);
      let owner = null;
      if (!admin) {
        if (managerCanSubmit) {
          // 管理者「代他人报名」：归属记为管理者的特别标签（只对管理员可见）。
          owner = manager.tag || manager.id;
        } else {
          owner = await validDeviceToken(db, request);
          if (!owner) return json({ error: "invalid_device_token", message: "设备令牌已失效，请重新获取后重试" }, 403);
        }
      }
      const countRow = await first(db, "SELECT COUNT(*) AS n FROM page_items WHERE page_id = ?", pageId);
      if (Number(countRow.n) >= MAX_PAGE_ITEMS) return json({ error: "该页面数据量已达上限" }, 409);
      const body = await readJson(request);
      const fields = parsePageFields(page.fields);
      const ranks = parseRanks(page.rank_options);
      const thOptions = parseThOptions(page.th_options);
      const data = sanitizePageItemData(fields, body.data != null ? body.data : body, ranks, thOptions);
      if (!hasAnyFieldValue(data)) return json({ error: "请至少填写一项内容" }, 400);
      const id = `pi_${randomHex(8)}`;
      const summary = summarizeItem(data);
      const statements = [
        stmt(
          db,
          "INSERT INTO page_items(id, page_id, data, owner_token, created_at) VALUES(?, ?, ?, ?, ?)",
          id, pageId, JSON.stringify(data), owner || ADMIN_LOG_TOKEN, Date.now()
        ),
        revStatement(db)
      ];
      // 全部来源（管理员 / 管理者 / 访客）的新增都写入审计日志（含完整数据），
      // 做到「全部改动都留痕」，日后可据此核对 / 找回任何一次录入。
      statements.splice(1, 0, logStatement(
        db, "ADD", `页面：${page.title}`,
        `${managerCanSubmit ? "代他人报名新增记录" : "新增填报记录"}${summary ? "：" + summary : ""}`,
        itemActor.name, itemActor.token, Date.now(),
        JSON.stringify({ itemId: id, data })
      ));
      await batch(db, statements);
      return json({ ok: true, id });
    }

    if (method === "DELETE" && itemId) {
      const item = await first(db, "SELECT * FROM page_items WHERE id = ? AND page_id = ?", itemId, pageId);
      if (!item) return json({ error: "数据不存在" }, 404);
      const candidate = deviceToken(request);
      const mine = !!candidate && item.owner_token === candidate && !!(await validDeviceToken(db, request));
      if (!admin && !managerCanManage && !mine) return json({ error: "无权删除该数据" }, 403);
      const removedSummary = summarizeItem(safeParseObject(item.data));
      const statements = [
        stmt(db, "DELETE FROM page_items WHERE id = ? AND page_id = ?", itemId, pageId),
        revStatement(db)
      ];
      // 全部来源的删除都写入审计日志（含被删记录的完整数据），删除痕迹与内容永久保留。
      statements.splice(1, 0, logStatement(
        db, "REMOVE", `页面：${page.title}`,
        `删除填报记录${removedSummary ? "：" + removedSummary : ""}`,
        itemActor.name, itemActor.token, Date.now(),
        JSON.stringify({ itemId, data: safeParseObject(item.data) })
      ));
      await batch(db, statements);
      return json({ ok: true });
    }

    // 修改页面记录：仅管理员或拥有「增删改页面数据」权限的该页面管理者。
    if (method === "PUT" && itemId) {
      const item = await first(db, "SELECT * FROM page_items WHERE id = ? AND page_id = ?", itemId, pageId);
      if (!item) return json({ error: "数据不存在" }, 404);
      if (!admin && !managerCanManage) return json({ error: "无权修改该数据" }, 403);
      const body = await readJson(request);
      const fields = parsePageFields(page.fields);
      const ranks = parseRanks(page.rank_options);
      const thOptions = parseThOptions(page.th_options);
      const data = sanitizePageItemData(fields, body.data != null ? body.data : body, ranks, thOptions);
      if (!hasAnyFieldValue(data)) return json({ error: "请至少填写一项内容" }, 400);
      const editedSummary = summarizeItem(data);
      const statements = [
        stmt(db, "UPDATE page_items SET data = ? WHERE id = ? AND page_id = ?", JSON.stringify(data), itemId, pageId),
        revStatement(db)
      ];
      // 全部来源的修改都写入审计日志（同时留存「修改前 → 修改后」的完整数据）。
      statements.splice(1, 0, logStatement(
        db, "EDIT", `页面：${page.title}`,
        `修改填报记录${editedSummary ? "：" + editedSummary : ""}`,
        itemActor.name, itemActor.token, Date.now(),
        JSON.stringify({ itemId, before: safeParseObject(item.data), after: data })
      ));
      await batch(db, statements);
      return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }

  // 页面访问密码解锁：校验密码后签发解锁令牌（不落库，随请求头带回）。
  const pageUnlockMatch = /^\/api\/pages\/([^/]+)\/unlock$/.exec(path);
  if (pageUnlockMatch) {
    if (method !== "POST") return json({ error: "method" }, 405);
    const pageId = decodePathPart(pageUnlockMatch[1]);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    if (!num(page.page_password_enabled)) return json({ ok: true, token: null });
    const rate = await checkRateLimit(db, request, "pageunlock", 10, 10 * 60 * 1000);
    if (rate.exceeded) return json({ error: "尝试过于频繁，请稍后再试" }, 429);
    const body = await readJson(request);
    const password = typeof body.password === "string" ? body.password : "";
    const ok = !!password && await verifyPassword(password, page.page_password_hash);
    if (!ok) return json({ error: "页面访问密码错误" }, 403);
    return json({ ok: true, token: await signPageUnlock(db, pageId) });
  }

  // 页面访问密码的设置 / 开关：管理员或该页面的管理者均可操作。
  const pagePwdMatch = /^\/api\/pages\/([^/]+)\/password$/.exec(path);
  if (pagePwdMatch) {
    if (method !== "PUT") return json({ error: "method" }, 405);
    const pageId = decodePathPart(pagePwdMatch[1]);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    const isAdmin = !!(await adminToken(request, db));
    const manager = isAdmin ? null : await managerSession(request, db);
    const assigned = !!manager && managerHasPage(manager, pageId);
    if (!isAdmin && !assigned) return json({ error: "没有操作权限" }, 403);
    const body = await readJson(request);
    const pw = await resolvePagePassword(env, body, page);
    if (pw.error) return json({ error: pw.error }, 400);
    const operator = isAdmin ? "管理员" : "管理者";
    const token = isAdmin ? ADMIN_LOG_TOKEN : (manager.tag || manager.id);
    await batch(db, [
      stmt(
        db,
        "UPDATE custom_pages SET page_password_enabled = ?, page_password_hash = ? WHERE id = ?",
        pw.enabled ? 1 : 0, pw.hash, pageId
      ),
      logStatement(
        db, "EDIT", `页面：${page.title}`,
        pw.enabled ? "开启了页面访问密码" : "关闭了页面访问密码", operator, token, Date.now(),
        JSON.stringify({ pageId, passwordEnabled: pw.enabled ? 1 : 0 })
      ),
      revStatement(db)
    ]);
    return json({ ok: true, passwordEnabled: pw.enabled });
  }

  // 页面段位管理：管理员或该页面的管理者（拥有「增删改页面数据」权限）可编辑该页面的段位选项。
  const pageRanksMatch = /^\/api\/pages\/([^/]+)\/ranks$/.exec(path);
  if (pageRanksMatch) {
    if (method !== "PUT") return json({ error: "method" }, 405);
    const pageId = decodePathPart(pageRanksMatch[1]);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    const isAdmin = !!(await adminToken(request, db));
    const manager = isAdmin ? null : await managerSession(request, db);
    const assigned = !!manager && managerHasPage(manager, pageId);
    const canManage = isAdmin || (assigned && managerPermissionsOf(manager).includes("manage_items"));
    if (!canManage) return json({ error: "没有操作权限" }, 403);
    const body = await readJson(request);
    const list = sanitizeRanks(Array.isArray(body.rankOptions) ? body.rankOptions : []);
    const operator = isAdmin ? "管理员" : "管理者";
    const token = isAdmin ? ADMIN_LOG_TOKEN : (manager.tag || manager.id);
    await batch(db, [
      stmt(db, "UPDATE custom_pages SET rank_options = ? WHERE id = ?", JSON.stringify(list), pageId),
      logStatement(
        db, "EDIT", `页面：${page.title}`, `更新页面段位（共 ${list.length} 个）`, operator, token, Date.now(),
        JSON.stringify({ pageId, rankOptions: list })
      ),
      revStatement(db)
    ]);
    return json({ ok: true, ranks: list });
  }

  // 页面本数管理：管理员或该页面的管理者（拥有「增删改页面数据」权限）可编辑该页面的本数选项。
  const pageThMatch = /^\/api\/pages\/([^/]+)\/th-options$/.exec(path);
  if (pageThMatch) {
    if (method !== "PUT") return json({ error: "method" }, 405);
    const pageId = decodePathPart(pageThMatch[1]);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    const isAdmin = !!(await adminToken(request, db));
    const manager = isAdmin ? null : await managerSession(request, db);
    const assigned = !!manager && managerHasPage(manager, pageId);
    const canManage = isAdmin || (assigned && managerPermissionsOf(manager).includes("manage_items"));
    if (!canManage) return json({ error: "没有操作权限" }, 403);
    const body = await readJson(request);
    const list = sanitizeThOptions(Array.isArray(body.thOptions) ? body.thOptions : []);
    const operator = isAdmin ? "管理员" : "管理者";
    const token = isAdmin ? ADMIN_LOG_TOKEN : (manager.tag || manager.id);
    await batch(db, [
      stmt(db, "UPDATE custom_pages SET th_options = ? WHERE id = ?", JSON.stringify(list), pageId),
      logStatement(
        db, "EDIT", `页面：${page.title}`, `更新页面本数（共 ${list.length} 个）`, operator, token, Date.now(),
        JSON.stringify({ pageId, thOptions: list })
      ),
      revStatement(db)
    ]);
    return json({ ok: true, thOptions: list });
  }

  // 页面配置的编辑 / 删除：编辑可由管理员或「被分配到本页面的管理者」操作；
  // 删除仅限管理员或管理员（持有「全部页面」通配）。服务端强制校验 assigned，普通管理者无法跨页改他人页面。
  const pageMatch = /^\/api\/pages\/([^/]+)$/.exec(path);
  if (pageMatch) {
    const pageId = decodePathPart(pageMatch[1]);
    const isAdmin = !!(await adminToken(request, db));
    const manager = isAdmin ? null : await managerSession(request, db);
    const isSuper = !!manager && isSuperManager(manager);
    const assigned = !!manager && managerHasPage(manager, pageId);
    const page = await first(db, "SELECT * FROM custom_pages WHERE id = ?", pageId);
    if (!page) return json({ error: "页面不存在" }, 404);
    if (method === "PUT") {
      if (!isAdmin && !assigned) return json({ error: "没有操作权限" }, 403);
      const body = await readJson(request);
      const next = normalizePageInput(body, page);
      if (next.error) return json({ error: next.error }, 400);
      const pw = await resolvePagePassword(env, body, page);
      if (pw.error) return json({ error: pw.error }, 400);
      // 管理员接管本页：无需访问密码，强制关闭密码设置。
      if (next.takeover) { pw.enabled = false; pw.hash = ""; }
      const operator = isAdmin ? "管理员" : (isSuper ? SUPER_MANAGER_NAME : "管理者");
      const logToken = isAdmin ? ADMIN_LOG_TOKEN : (manager.tag || manager.id);
      // 对比保存前后的自定义模块（blocks），把「新增 / 移除的模块（含模板）及其完整数据」记入审计日志，
      // 满足「以后不管加入什么新模板都要记录下来，并自动录入那个模板的全部数据」。
      const prevBlocks = Array.isArray(safeParseJson(page.blocks)) ? safeParseJson(page.blocks) : [];
      const nextBlocks = Array.isArray(next.blocks) ? next.blocks : [];
      const prevBlockIds = new Set(prevBlocks.map(b => b && b.id).filter(Boolean));
      const nextBlockIds = new Set(nextBlocks.map(b => b && b.id).filter(Boolean));
      const addedBlocks = nextBlocks.filter(b => b && b.id && !prevBlockIds.has(b.id));
      const removedBlocks = prevBlocks.filter(b => b && b.id && !nextBlockIds.has(b.id));
      const blockNote = [
        addedBlocks.length ? `新增模块 ${addedBlocks.length} 个` : "",
        removedBlocks.length ? `移除模块 ${removedBlocks.length} 个` : ""
      ].filter(Boolean).join("，");
      const configNote = `更新本页设置（${next.access === "public" ? "公开" : "仅管理员"}${pw.enabled ? "，已开启访问密码" : ""}）`;
      await batch(db, [
        stmt(
          db,
          "UPDATE custom_pages SET title = ?, subtitle = ?, icon = ?, access = ?, content = ?, form_enabled = ?, fields = ?, submit_access = ?, page_password_enabled = ?, page_password_hash = ?, rank_options = ?, th_options = ?, font_family = ?, font_scale = ?, texts = ?, timezone = ?, modules = ?, worklayout = ?, blocks = ?, takeover = ? WHERE id = ?",
          next.title, next.subtitle, next.icon, next.access, next.content, next.formEnabled ? 1 : 0,
          JSON.stringify(next.fields), next.submitAccess, pw.enabled ? 1 : 0, pw.hash, JSON.stringify(next.ranks), JSON.stringify(next.thOptions),
          next.fontFamily, next.fontScale, JSON.stringify(next.texts), next.timezone, JSON.stringify(next.modules),
          JSON.stringify(next.worklayout), JSON.stringify(next.blocks), next.takeover ? 1 : 0, pageId
        ),
        logStatement(
          db, "EDIT", `页面：${next.title}`,
          blockNote ? `${configNote}；${blockNote}` : configNote,
          operator, logToken, Date.now(),
          JSON.stringify({
            title: next.title, access: next.access, formEnabled: next.formEnabled, submitAccess: next.submitAccess,
            fields: next.fields, texts: next.texts, modules: next.modules, worklayout: next.worklayout,
            addedBlocks, removedBlocks, blockCount: nextBlocks.length
          })
        ),
        revStatement(db)
      ]);
      return json({ ok: true });
    }
    if (method === "DELETE") {
      if (!isAdmin && !isSuper) return json({ error: "没有操作权限" }, 403);
      const removed = await first(db, "SELECT COUNT(*) AS n FROM page_items WHERE page_id = ?", pageId);
      await batch(db, [
        stmt(db, "DELETE FROM page_items WHERE page_id = ?", pageId),
        stmt(db, "DELETE FROM custom_pages WHERE id = ?", pageId),
        logStatement(db, "REMOVE", "自定义页面", `删除页面：${page.title}（同时移除 ${removed.n} 条数据）`,
          isAdmin ? "管理员" : SUPER_MANAGER_NAME, isAdmin ? ADMIN_LOG_TOKEN : (manager.tag || manager.id), Date.now(),
          JSON.stringify({ id: pageId, title: page.title, removedItems: Number(removed.n) || 0 })),
        revStatement(db)
      ]);
      return json({ ok: true, removedItems: Number(removed.n) || 0 });
    }
    return json({ error: "method" }, 405);
  }

  if (path === "/api/signup") {
    if (method !== "POST") return json({ error: "method" }, 405);
    const rate = await checkRateLimit(db, request, "signup", SIGNUP_RATE_LIMIT, SIGNUP_RATE_WINDOW_MS);
    if (rate.exceeded) return json({ error: "提交过于频繁，请稍后再试" }, 429);
    // 管理员可直接操作；被分配到该部落所属页面的管理者可代他人报名；
    // 普通访客只接受服务端签发过（或迁移前已绑定过报名）的设备令牌。
    const adminActor = !!(await adminToken(request, db));
    const manager = adminActor ? null : await managerSession(request, db);
    const body = await readJson(request);
    const clanId = String(body.clanId || "");
    const clan = await first(db, "SELECT id, name, capacity, page_id FROM clans WHERE id = ?", clanId);
    if (!clan) return json({ error: "部落不存在" }, 404);
    // 管理者只对自己被分配页面的部落生效。
    const managerCanClan = !!manager && managerHasPage(manager, clan.page_id);
    let actor;
    let operatorName;
    if (adminActor) {
      actor = ADMIN_LOG_TOKEN;
      operatorName = "管理员";
    } else if (managerCanClan) {
      actor = manager.tag || manager.id;
      operatorName = "管理者";
    } else {
      const candidateDevice = deviceToken(request);
      if (!candidateDevice) return json({ error: "missing_device_token", message: "缺少或非法的设备令牌" }, 400);
      actor = await validDeviceToken(db, request);
      if (!actor) return json({ error: "invalid_device_token", message: "设备令牌已失效，请重新获取后重试" }, 403);
      operatorName = null;
    }
    const role = body.role === "sub" ? "sub" : "main";
    // 本数校验：主页面用固定本数，自定义页面用本页自己的本数选项。
    let allowedTh = ALLOWED_TH;
    if (clan.page_id !== MAIN_PAGE_ID) {
      const pageRow = await first(db, "SELECT th_options FROM custom_pages WHERE id = ?", clan.page_id);
      allowedTh = new Set(["", ...(pageRow ? parseThOptions(pageRow.th_options) : [])]);
    }
    const th = allowedTh.has(body.th) ? body.th : "";
    const name = String(body.name || "").trim().slice(0, 40);
    if (!name) return json({ error: "昵称不能为空" }, 400);
    const text = th ? `${name} ${th}` : name;
    const entryId = `e_${randomHex(8)}`;
    const now = Date.now();
    const results = await batch(db, [
      stmt(
        db,
        `INSERT INTO entries(id, clan_id, role, name, owner_token, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE (? = 'main' AND
           (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'main') <
           (SELECT capacity FROM clans WHERE id = ?))
           OR (? = 'sub' AND
           (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'sub') < ?)`,
        entryId, clan.id, role, text, actor, now,
        role, clan.id, clan.id, role, clan.id, MAX_SUBS_PER_CLAN
      ),
      logStatement(
        db, "ADD", clan.name,
        `${operatorName ? `${operatorName}代报名` : "新增"}【${role === "sub" ? "替补" : "正选"}】：${text}`,
        operatorName || name, actor, now,
        JSON.stringify({ entryId, clanId: clan.id, name: text, role, owner: actor })
      ),
      revStatement(db)
    ]);
    if (!(results[0]?.meta?.changes > 0)) {
      return role === "sub"
        ? json({ error: "sub_full", message: "替补席位已满，请联系本页管理者" }, 409)
        : json({ error: "full", message: "正选名额已满，请改报替补" }, 409);
    }
    return json({ ok: true, entryId });
  }

  const entryMatch = /^\/api\/entries\/([^/]+)(\/move)?$/.exec(path);
  if (entryMatch) {
    const entryId = decodePathPart(entryMatch[1]);
    const isMove = !!entryMatch[2];
    const entry = await first(db, "SELECT * FROM entries WHERE id = ?", entryId);
    if (!entry) return json({ error: "报名不存在" }, 404);
    const clan = await first(db, "SELECT * FROM clans WHERE id = ?", entry.clan_id);
    if (!clan) return json({ error: "部落不存在" }, 404);
    const admin = await adminToken(request, db);
    const manager = admin ? null : await managerSession(request, db);
    // 被分配到该报名所属页面的管理者，视同管理员对本页报名做运营操作。
    const managerCanClan = !!manager && managerHasPage(manager, clan.page_id);
    const canManage = !!admin || managerCanClan;
    // 归属判定同样要求令牌是服务端签发过的，伪造令牌无法认领/篡改报名。
    const candidateDevice = deviceToken(request);
    const device = !canManage && candidateDevice === entry.owner_token
      ? await validDeviceToken(db, request)
      : null;
    const operatorName = admin ? "管理员" : (managerCanClan ? "管理者" : null);
    const operatorToken = admin ? ADMIN_LOG_TOKEN : (managerCanClan ? (manager.tag || manager.id) : null);

    if (isMove) {
      if (method !== "POST") return json({ error: "method" }, 405);
      if (!canManage) return json({ error: "没有操作权限" }, 403);
      const body = await readJson(request);
      const toSub = body.direction === "toSub";
      const nextRole = toSub ? "sub" : "main";
      const results = await batch(db, [
        stmt(
          db,
          `UPDATE entries SET role = ? WHERE id = ? AND (
             role = ? OR
             (? = 'main' AND
               (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'main') <
               (SELECT capacity FROM clans WHERE id = ?)) OR
             (? = 'sub' AND
               (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'sub') < ?)
          )`,
          nextRole, entryId, nextRole, nextRole, entry.clan_id, entry.clan_id,
          nextRole, entry.clan_id, MAX_SUBS_PER_CLAN
        ),
        logStatement(db, "EDIT", clan.name, `${toSub ? "转为替补" : "升为正选"}：${entry.name}`, operatorName, operatorToken, Date.now(),
          JSON.stringify({ entryId, name: entry.name, from: entry.role, to: nextRole })),
        revStatement(db)
      ]);
      if (!(results[0]?.meta?.changes > 0)) {
        const current = await first(db, "SELECT role FROM entries WHERE id = ?", entryId);
        if (!current) return json({ error: "报名不存在" }, 404);
        const count = await first(
          db,
          "SELECT COUNT(*) AS n FROM entries WHERE clan_id = ? AND role = 'main'",
          entry.clan_id
        );
        if (!toSub && current.role !== "main" && count.n >= clan.capacity) {
          return json({ error: "正选已满，无法升为正选" }, 409);
        }
        if (toSub && current.role !== "sub") {
          const subCount = await first(
            db,
            "SELECT COUNT(*) AS n FROM entries WHERE clan_id = ? AND role = 'sub'",
            entry.clan_id
          );
          if (subCount.n >= MAX_SUBS_PER_CLAN) {
            return json({ error: "sub_full", message: "替补席位已满，请联系本页管理者" }, 409);
          }
        }
        return json({ error: "报名不存在" }, 404);
      }
      return json({ ok: true });
    }

    const isOwner = !!device && entry.owner_token === device;
    if (!canManage && !isOwner) return json({ error: "无权操作该报名" }, 403);

    if (method === "PATCH") {
      const body = await readJson(request);
      // 本数校验：主页面用固定本数，自定义页面用本页自己的本数选项。
      let allowedTh = ALLOWED_TH;
      if (clan.page_id !== MAIN_PAGE_ID) {
        const pageRow = await first(db, "SELECT th_options FROM custom_pages WHERE id = ?", clan.page_id);
        allowedTh = new Set(["", ...(pageRow ? parseThOptions(pageRow.th_options) : [])]);
      }
      const th = allowedTh.has(body.th) ? body.th : "";
      const name = String(body.name || "").trim().slice(0, 40);
      if (!name) return json({ error: "昵称不能为空" }, 400);
      const newText = body.th && th ? `${name} ${th}` : name;
      const where = canManage ? "id = ?" : "id = ? AND owner_token = ?";
      const result = await saveChange(
        db,
        stmt(db, `UPDATE entries SET name = ?, owner_token = ? WHERE ${where}`, ...(
          canManage ? [newText, entry.owner_token, entryId] : [newText, entry.owner_token, entryId, device]
        )),
        logStatement(db, "EDIT", clan.name, `修改报名：${entry.name} ➔ ${newText}`, canManage ? operatorName : name, canManage ? operatorToken : device, Date.now(),
          JSON.stringify({ entryId, before: entry.name, after: newText }))
      );
      if (!result) {
        return json({ error: "无权操作该报名" }, 403);
      }
      return json({ ok: true });
    }

    if (method === "DELETE") {
      const condition = canManage ? "id = ?" : "id = ? AND owner_token = ?";
      const args = canManage ? [entryId] : [entryId, device];
      // 删除报名时，日志里始终记录「该报名本人的设备码」而不是管理员令牌，
      // 这样即便管理员替他退赛，这个人的设备码与历史报名记录也会永久留在日志中
      // （任何人都删不掉，因为只新增不修改），便于日后核对迁移前/退赛前的数据。
      const result = await saveChange(
        db,
        stmt(db, `DELETE FROM entries WHERE ${condition}`, ...args),
        logStatement(
          db,
          "REMOVE",
          clan.name,
          `移除/退赛：${entry.name}${canManage ? `（${operatorName}操作）` : ""}，原设备码：${entry.owner_token}`,
          canManage ? operatorName : entry.name,
          entry.owner_token || (canManage ? operatorToken : device),
          Date.now(),
          JSON.stringify({ entryId, name: entry.name, role: entry.role, owner_token: entry.owner_token })
        )
      );
      if (!result) return json({ error: "无权操作该报名" }, 403);
      return json({ ok: true });
    }

    return json({ error: "method" }, 405);
  }

  // -------------------------------------------------------------------------
  // 设备上报：多台手机 / 平板的游戏库汇总。
  //   - /api/report/sync       上报（用设备上报令牌 #R-，不要求站点登录）
  //   - /api/report/games      读取游戏库（管理员；被分配的管理者可带 page= 读本页）
  //   - /api/report/games/:id  人工标注一条游戏（状态 / 备注 / 评价 / 评分）
  //   - /api/report/pages      设备端（#R- 令牌）读取 / 设置游戏库归属页面
  //   - /api/report/events     读取安装 / 卸载历史（同上）
  //   - /api/admin/report-devices[/:id]  设备令牌的创建 / 列表 / 改名 / 停用 / 删除 / 绑定页面（同上）
  // -------------------------------------------------------------------------
  const reportDeviceMatch = /^\/api\/admin\/report-devices\/([^/]+)$/.exec(path);
  const reportGameMatch = /^\/api\/report\/games\/([^/]+)$/.exec(path);
  const isReportRoute = path === "/api/report/sync" || path === "/api/report/games" || !!reportGameMatch
    || path === "/api/report/events" || path === "/api/report/pages"
    || path === "/api/report/cover" || path === "/api/report/cover-search"
    || path === "/api/report/cover-autofill"
    || path === "/api/admin/report-devices" || !!reportDeviceMatch;
  if (isReportRoute) {
    // 设备端（#R- 令牌）自助读取 / 设置「我的游戏库归属哪个页面」，不要求站点登录。
    if (path === "/api/report/pages") {
      if (method === "GET") return reportDevicePages(db, request);
      if (method === "PUT" || method === "POST") return reportDeviceBindPage(db, request);
      return json({ error: "method" }, 405);
    }
    // 封面图代理：<img> 无法带鉴权头，且需同源才能过 CSP，故公开访问（仅白名单图床）。
    if (path === "/api/report/cover") {
      if (method !== "GET") return json({ error: "method" }, 405);
      return reportCoverProxy(request);
    }

    // 站点级操作者（管理员，或持有「全部页面」通配的管理员）才能读取 / 管理设备。
    const ownerToken = await adminToken(request, db);
    const reportManager = ownerToken ? null : await managerSession(request, db);
    const managerScope = reportManager ? managerPageScope(reportManager) : { wildcard: false, has: () => false };
    const siteOperator = !!ownerToken || (reportManager && managerScope.wildcard);
    const denied = siteOperator ? null : json({ error: "没有操作权限" }, 403);

    // 「按名字搜封面」：仅站点级操作者 / 管理员可用（避免本站被当成公开搜索代理刷上游额度）。
    if (path === "/api/report/cover-search") {
      if (method !== "GET") return json({ error: "method" }, 405);
      if (denied) return denied;
      return reportCoverSearch(request, env);
    }
    // 「自动补全封面」：给还没封面的游戏自动搜一张（站点级 / 对应页面管理者可用）。
    if (path === "/api/report/cover-autofill") {
      if (method !== "POST") return json({ error: "method" }, 405);
      return reportCoverAutofill(db, request, env, siteOperator, managerScope);
    }

    if (path === "/api/report/sync") {
      if (method !== "POST") return json({ error: "method" }, 405);
      const rate = await checkRateLimit(db, request, "report-sync", REPORT_SYNC_RATE_LIMIT, REPORT_SYNC_RATE_WINDOW_MS);
      if (rate.exceeded) return json({ error: "请求过于频繁，请稍后再试" }, 429);
      return reportSync(db, request);
    }
    if (path === "/api/report/games") {
      if (method === "GET") {
        // 站点级操作者可看全部；被分配到某页面的管理者只能看该页面（须带 page 参数）。
        if (!siteOperator) {
          const pageParam = url.searchParams.get("page") || "";
          if (!pageParam || !managerScope.has(pageParam)) return denied || json({ error: "没有操作权限" }, 403);
        }
        return reportListGames(db, url);
      }
      // 手动添加一条游戏（网站端录入，归属页面由 pageId 指定）。
      if (method === "POST") return reportGameCreate(db, request, siteOperator, managerScope);
      return json({ error: "method" }, 405);
    }
    if (reportGameMatch) {
      const gameId = reportGameMatch[1];
      // 权限：站点级操作者，或被分配到该游戏所属页面的管理者。
      if (!siteOperator) {
        const gameRow = await first(
          db,
          "SELECT d.page_id AS page_id FROM report_games g JOIN report_devices d ON d.id = g.device_id WHERE g.id = ?",
          gameId
        );
        if (!gameRow) return json({ error: "游戏不存在" }, 404);
        if (!managerScope.has(gameRow.page_id || MAIN_PAGE_ID)) return json({ error: "没有操作权限" }, 403);
      }
      // DELETE：把「扫描错误 / 不是游戏」的条目移除（软删除，隐藏）。
      if (method === "DELETE") return reportGameDelete(db, gameId);
      if (method !== "PUT" && method !== "POST") return json({ error: "method" }, 405);
      return reportGameUpdate(db, request, gameId);
    }
    if (path === "/api/report/events") {
      if (method !== "GET") return json({ error: "method" }, 405);
      if (denied) return denied;
      return reportListEvents(db, url);
    }
    if (path === "/api/admin/report-devices") {
      if (denied) return denied;
      if (method === "GET") return reportDeviceList(db);
      if (method === "POST") return reportDeviceCreate(db, request);
      return json({ error: "method" }, 405);
    }
    if (reportDeviceMatch) {
      if (denied) return denied;
      const reportDeviceId = reportDeviceMatch[1];
      if (method === "PUT") return reportDeviceUpdate(db, request, reportDeviceId);
      if (method === "DELETE") return reportDeviceDelete(db, reportDeviceId);
      return json({ error: "method" }, 405);
    }
  }

  const archiveDetail = /^\/api\/archives\/(\d+)$/.exec(path);
  const clanMatch = /^\/api\/clans\/([^/]+)$/.exec(path);
  const knownAdminRoute =
    path === "/api/clans" ||
    path === "/api/logs" ||
    path === "/api/archives" ||
    !!archiveDetail ||
    path === "/api/settings" ||
    path === "/api/ranks" ||
    !!clanMatch ||
    path === "/api/reset" ||
    path === "/api/admin/import";
  if (!knownAdminRoute) return json({ error: "not found" }, 404);

  // /api/clans 用 POST 新增；/api/clans/:id 用 PUT 编辑、DELETE 删除；
  // 其余管理端接口沿用固定的 GET / PUT / POST。
  const isClanMutation = !!clanMatch && (method === "PUT" || method === "DELETE");
  const expectedMethod =
    path === "/api/clans" || path === "/api/reset" || path === "/api/admin/import" ? "POST" :
      path === "/api/settings" || path === "/api/ranks" || clanMatch ? "PUT" : "GET";
  if (method !== expectedMethod && !isClanMutation) return json({ error: "method" }, 405);
  const token = await adminToken(request, db);
  const adminActor = token ? { name: "管理员", token: ADMIN_LOG_TOKEN } : null;
  const currentManager = adminActor ? null : await managerSession(request, db);
  const managerPerms = currentManager ? managerPermissionsOf(currentManager) : [];
  // 管理者的页面归属：被分配到某页面的管理者（或持有「全部页面」通配的管理者），
  // 可管理该页面自身的部落 / 报名 / 导入 / 清空。
  const managerScope = currentManager ? managerPageScope(currentManager) : { wildcard: false, has: () => false };
  // 站点级操作者：真正的管理员，或持有「全部页面」通配的管理员。
  // 站点级接口（/api/settings、审计日志、归档等）据此放行；管理员行为不变。
  const siteActor = adminActor || (currentManager && managerScope.wildcard
    ? { name: SUPER_MANAGER_NAME, token: currentManager.tag || currentManager.id }
    : null);
  // 按页面解析写操作主体：管理员，或被分配到该页面的管理者（含管理员）。
  const pageActor = (pageId) => {
    if (adminActor) return adminActor;
    if (currentManager && managerScope.has(pageId)) {
      return { name: managerScope.wildcard ? SUPER_MANAGER_NAME : "管理者", token: currentManager.tag || currentManager.id };
    }
    return null;
  };
  // 全局段位库：管理员、持有「全部页面」通配的管理员，或拥有「管理段位库」权限的管理者。
  const ranksActor = adminActor || (currentManager && (managerScope.wildcard || managerPerms.includes("manage_ranks"))
    ? { name: managerScope.wildcard ? SUPER_MANAGER_NAME : "管理者", token: currentManager.tag || currentManager.id }
    : null);

  if (path === "/api/admin/import") {
    const body = await readJson(request);
    // 归属页面：优先取目标部落所在页面，其次请求指定的页面，最后回退主页面。
    let importPageId = MAIN_PAGE_ID;
    if (body.clanId) {
      const target = await first(db, "SELECT page_id FROM clans WHERE id = ?", String(body.clanId));
      if (target) importPageId = target.page_id;
    } else if (body.pageId) {
      importPageId = String(body.pageId);
    }
    const actor = pageActor(importPageId);
    if (!actor) return json({ error: "没有操作权限" }, 403);
    const clanRows = await all(db, "SELECT id, name, capacity FROM clans WHERE page_id = ? ORDER BY sort ASC", importPageId);
    const parsed = parseImportLines(
      body.text,
      clanRows,
      String(body.clanId || ""),
      body.role === "sub" ? "sub" : "main"
    );
    const skipped = parsed
      .filter(item => !item.ok)
      .map(item => ({ line: item.line, text: item.raw, reason: item.reason }));
    const demoted = [];
    const now = Date.now();
    const statements = [];
    const inserted = [];
    for (const item of parsed) {
      if (!item.ok) continue;
      const text = item.th ? `${item.name} ${item.th}` : item.name;
      const insertIndex = statements.length;
      statements.push(stmt(
        db,
        `INSERT INTO entries(id, clan_id, role, name, owner_token, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE (? = 'main' AND
           (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'main') <
           (SELECT capacity FROM clans WHERE id = ?))
           OR (? = 'sub' AND
           (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'sub') < ?)`,
        `e_${randomHex(8)}`, item.clanId, item.role, text, IMPORT_OWNER_TOKEN, now,
        item.role, item.clanId, item.clanId, item.role, item.clanId, MAX_SUBS_PER_CLAN
      ));
      statements.push(logStatement(
        db, "ADD", item.clanName,
        `批量导入【${item.role === "sub" ? "替补" : "正选"}】：${text}`,
        actor.name, actor.token, now,
        JSON.stringify({ clanId: item.clanId, name: text, role: item.role, owner: IMPORT_OWNER_TOKEN })
      ));
      inserted.push({ item, insertIndex });
    }

    let added = 0;
    const demoteCandidates = [];
    if (statements.length) {
      const results = await batch(db, statements);
      for (const ref of inserted) {
        if ((results[ref.insertIndex]?.meta?.changes || 0) > 0) {
          added += 1;
        } else if (ref.item.role === "main") {
          // 正选名额已满 → 转入第二轮自动改报替补。
          demoteCandidates.push(ref.item);
        } else {
          skipped.push({ line: ref.item.line, text: ref.item.raw, reason: "替补席位已满" });
        }
      }
    }

    // 第二轮：正选已满的条目自动改为替补；若替补也满才跳过。
    if (demoteCandidates.length) {
      const demoteStatements = [];
      const demoteRefs = [];
      for (const item of demoteCandidates) {
        const text = item.th ? `${item.name} ${item.th}` : item.name;
        const insertIndex = demoteStatements.length;
        demoteStatements.push(stmt(
          db,
          `INSERT INTO entries(id, clan_id, role, name, owner_token, created_at)
           SELECT ?, ?, 'sub', ?, ?, ?
           WHERE (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'sub') < ?`,
          `e_${randomHex(8)}`, item.clanId, text, IMPORT_OWNER_TOKEN, now,
          item.clanId, MAX_SUBS_PER_CLAN
        ));
        demoteStatements.push(logStatement(
          db, "ADD", item.clanName,
          `批量导入【正选已满自动转替补】：${text}`,
          actor.name, actor.token, now,
          JSON.stringify({ clanId: item.clanId, name: text, role: "sub", owner: IMPORT_OWNER_TOKEN, demotedFrom: "main" })
        ));
        demoteRefs.push({ item, insertIndex, text });
      }
      const demoteResults = await batch(db, demoteStatements);
      for (const ref of demoteRefs) {
        if ((demoteResults[ref.insertIndex]?.meta?.changes || 0) > 0) {
          added += 1;
          demoted.push({ line: ref.item.line, text: ref.item.raw, clan: ref.item.clanName, name: ref.text });
        } else {
          skipped.push({ line: ref.item.line, text: ref.item.raw, reason: "正选与替补均已满" });
        }
      }
    }

    if (added > 0) {
      await stmt(
        db,
        "UPDATE settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'rev'"
      ).run();
    }
    return json({ ok: true, added, total: parsed.length, skipped, demoted });
  }

  if (path === "/api/logs") {
    if (!siteActor) return json({ error: "没有操作权限" }, 403);
    // 返回全部历史记录（不再截断），管理员可下拉查看完整报名/操作历史。
    const rows = await all(db, "SELECT * FROM logs ORDER BY id DESC");
    return json({
      logs: rows.map(row => ({
        // 原始毫秒时间戳：供前端按「日期 / 时间范围」精确筛选（time 为本地化展示串，不便于比较）。
        ts: row.time,
        time: formatDateTime(row.time),
        type: row.type,
        clan: row.clan,
        details: row.details,
        operator: row.operator,
        token: /^[a-f0-9]{48}$/i.test(row.token || "") ? ADMIN_LOG_TOKEN : row.token,
        // 完整数据快照（JSON 字符串）：用于日后核对 / 找回被改删的数据。
        payload: row.payload || ""
      }))
    });
  }

  if (path === "/api/archives") {
    if (!siteActor) return json({ error: "没有操作权限" }, 403);
    const rows = await all(db, "SELECT id, period, created_at FROM archives ORDER BY id DESC");
    return json({
      archives: rows.map(row => ({
        id: row.id,
        period: row.period,
        createdAt: formatDateTime(row.created_at)
      }))
    });
  }

  if (archiveDetail) {
    if (!siteActor) return json({ error: "没有操作权限" }, 403);
    const row = await first(db, "SELECT * FROM archives WHERE id = ?", Number(archiveDetail[1]));
    if (!row) return json({ error: "归档不存在" }, 404);
    return json({
      period: row.period,
      createdAt: formatDateTime(row.created_at),
      data: JSON.parse(row.payload)
    });
  }

  if (path === "/api/settings") {
    if (!siteActor) return json({ error: "没有操作权限" }, 403);
    const body = await readJson(request);
    const updates = [];
    const labels = [];
    // 标题：仅在请求带该字段时校验并更新（保持向后兼容：老前端同时传两个标题）。
    if (Object.prototype.hasOwnProperty.call(body, "mainTitle")) {
      const mainTitle = String(body.mainTitle || "").trim().slice(0, 60);
      if (!mainTitle) return json({ error: "标题不能为空" }, 400);
      updates.push(["mainTitle", mainTitle]);
      labels.push("主标题");
    }
    if (Object.prototype.hasOwnProperty.call(body, "subTitle")) {
      const subTitle = String(body.subTitle || "").trim().slice(0, 80);
      if (!subTitle) return json({ error: "标题不能为空" }, 400);
      updates.push(["subTitle", subTitle]);
      labels.push("副标题");
    }
    // 全站字体：fontFamily 为自定义字体栈（可为空 = 系统默认），fontScale 为字号缩放。
    if (Object.prototype.hasOwnProperty.call(body, "fontFamily")) {
      updates.push(["fontFamily", String(body.fontFamily || "").trim().slice(0, 160)]);
      labels.push("字体");
    }
    if (Object.prototype.hasOwnProperty.call(body, "fontScale")) {
      const scale = String(body.fontScale || "1");
      updates.push(["fontScale", FONT_SCALE_VALUES.has(scale) ? scale : "1"]);
      labels.push("字号");
    }
    // 主页面自定义：导航名称（mainLabel）与主页面正文（mainContent）。
    if (Object.prototype.hasOwnProperty.call(body, "mainLabel")) {
      updates.push(["mainLabel", String(body.mainLabel || "").trim().slice(0, MAX_NAV_LABEL)]);
      labels.push("主页面名称");
    }
    if (Object.prototype.hasOwnProperty.call(body, "mainContent")) {
      updates.push(["mainContent", String(body.mainContent || "").slice(0, MAX_PAGE_CONTENT)]);
      labels.push("主页面正文");
    }
    // 自助建页开关：管理员可一键开放 / 关闭访客自助创建页面与管理者账号。
    if (Object.prototype.hasOwnProperty.call(body, "selfServeEnabled")) {
      updates.push([SELF_SERVE_SETTING_KEY, body.selfServeEnabled ? "1" : "0"]);
      labels.push(body.selfServeEnabled ? "开启自助建页" : "关闭自助建页");
    }
    // 默认首页：设为一个自定义页面 id（空字符串 = 主界面）。
    if (Object.prototype.hasOwnProperty.call(body, "defaultPageId")) {
      const pageId = String(body.defaultPageId || "").trim();
      if (pageId) {
        const exists = await first(db, "SELECT id FROM custom_pages WHERE id = ?", pageId);
        if (!exists) return json({ error: "默认首页不存在" }, 400);
      }
      updates.push(["defaultPageId", pageId]);
      labels.push("默认首页");
    }
    // 全站文案：整包替换。空字符串表示恢复默认（不写入该键）。
    if (body.texts && typeof body.texts === "object" && !Array.isArray(body.texts)) {
      const entries = Object.entries(body.texts).slice(0, MAX_TEXT_ENTRIES);
      const clean = {};
      for (const [key, value] of entries) {
        const text = String(value == null ? "" : value).slice(0, MAX_TEXT_VALUE);
        if (text) clean[String(key).slice(0, 60)] = text;
      }
      updates.push(["texts", JSON.stringify(clean)]);
      labels.push("文案");
    }
    // 站点默认时区：留空表示默认马来西亚（Asia/Kuala_Lumpur）。主界面与未单独设时区的页面都跟随它。
    if (Object.prototype.hasOwnProperty.call(body, "timezone")) {
      updates.push(["siteTimezone", sanitizeTimezone(body.timezone)]);
      labels.push("站点时区");
    }
    // 主界面功能模块开关（联赛倒计时 / 部落战可开时间）：管理员可为主界面开启。
    if (Object.prototype.hasOwnProperty.call(body, "mainModules")) {
      updates.push(["mainModules", JSON.stringify(parseModules(body.mainModules))]);
      labels.push("主界面功能模块");
    }
    // 主界面自定义模块（通用模块）：管理员可为整个主界面配置通用模块，随云端同步。
    if (Object.prototype.hasOwnProperty.call(body, "mainBlocks")) {
      updates.push(["mainBlocks", JSON.stringify(sanitizePageBlocks(body.mainBlocks))]);
      labels.push("主界面自定义模块");
    }
    // 气泡菜单与权限配置：管理员可配置每个功能项的可见角色 / 分组 / 顺序（全站生效，随云端同步）。
    if (Object.prototype.hasOwnProperty.call(body, "menuConfig")) {
      updates.push(["menuConfig", JSON.stringify(sanitizeMenuConfig(body.menuConfig))]);
      labels.push("气泡菜单与权限");
    }
    if (!updates.length) return json({ error: "没有需要更新的内容" }, 400);
    const statements = updates.map(([key, value]) =>
      stmt(db, "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value)
    );
    statements.push(logStatement(
      db, "EDIT", "全局设置", `更新全局设置（${labels.join("、")}）`, siteActor.name, siteActor.token, Date.now(),
      JSON.stringify({ updatedKeys: updates.map(([key]) => key), values: Object.fromEntries(updates) })
    ));
    statements.push(revStatement(db));
    await batch(db, statements);
    return json({ ok: true });
  }

  if (path === "/api/ranks") {
    if (!ranksActor) return json({ error: "没有操作权限" }, 403);
    const body = await readJson(request);
    const list = Array.isArray(body.rankOptions) ? body.rankOptions : [];
    const seen = new Set();
    const clean = [];
    for (const rank of list) {
      const value = String(rank && rank.value || "").trim().slice(0, 20);
      if (!value || seen.has(value)) continue;
      seen.add(value);
      clean.push({
        value,
        label: String(rank.label || value).trim().slice(0, 20),
        color: VALID_COLORS.has(rank.color) ? rank.color : "sky"
      });
    }
    if (!clean.length) return json({ error: "至少保留一个段位" }, 400);
    await batch(db, [
      stmt(db, "INSERT INTO settings(key, value) VALUES('rankOptions', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify(clean)),
      logStatement(db, "EDIT", "全局设置", `${ranksActor.name}更新段位库（共 ${clean.length} 个段位）`, ranksActor.name, ranksActor.token, Date.now(), JSON.stringify({ rankOptions: clean })),
      revStatement(db)
    ]);
    return json({ ok: true });
  }

  if (path === "/api/clans") {
    const body = await readJson(request);
    // 归属页面：默认主页面；自定义页面新增部落时前端会带上 pageId。
    const pageId = body.pageId ? String(body.pageId) : MAIN_PAGE_ID;
    const actor = pageActor(pageId);
    if (!actor) return json({ error: "没有操作权限" }, 403);
    const name = String(body.name || "").trim().slice(0, 40);
    const tag = String(body.tag || "").trim().slice(0, 20);
    const rank = String(body.rank || "").trim().slice(0, 20);
    const category = String(body.category || "").trim().slice(0, 20);
    const capacity = Math.min(MAX_CLAN_CAPACITY, Math.max(1, Number.parseInt(body.capacity, 10) || 30));
    const time = String(body.time || "").trim().slice(0, 60);
    const requirement = String(body.requirement || "").trim().slice(0, 300);
    if (!name || !tag || !rank || !category || !time || !requirement) {
      return json({ error: "存在必填项为空" }, 400);
    }
    const row = await first(db, "SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM clans WHERE page_id = ?", pageId);
    const id = `clan_${randomHex(8)}`;
    const results = await batch(db, [
      stmt(
        db,
        "INSERT INTO clans(id, page_id, sort, name, tag, rank, category, capacity, time, requirement) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        id, pageId, row.next, name, tag, rank, category, capacity, time, requirement
      ),
      logStatement(db, "ADD", name, `${actor.name}新增了部落`, actor.name, actor.token, Date.now(),
        JSON.stringify({ id, pageId, name, tag, rank, category, capacity, time, requirement })),
      revStatement(db)
    ]);
    if (!(results[0]?.meta?.changes > 0)) {
      return json({ error: "新增部落失败" }, 409);
    }
    return json({ ok: true, id });
  }

  if (clanMatch) {
    const clanId = decodePathPart(clanMatch[1]);
    const clan = await first(db, "SELECT * FROM clans WHERE id = ?", clanId);
    if (!clan) return json({ error: "部落不存在" }, 404);
    const actor = pageActor(clan.page_id);
    if (!actor) return json({ error: "没有操作权限" }, 403);

    if (method === "DELETE") {
      const entryCount = await first(db, "SELECT COUNT(*) AS n FROM entries WHERE clan_id = ?", clanId);
      await batch(db, [
        stmt(db, "DELETE FROM entries WHERE clan_id = ?", clanId),
        stmt(db, "DELETE FROM clans WHERE id = ?", clanId),
        logStatement(
          db,
          "REMOVE",
          clan.name,
          `${actor.name}删除了部落（同时移除 ${entryCount.n} 条报名记录）`,
          actor.name,
          actor.token,
          Date.now(),
          JSON.stringify({ id: clan.id, pageId: clan.page_id, name: clan.name, tag: clan.tag, removedEntries: entryCount.n })
        ),
        revStatement(db)
      ]);
      return json({ ok: true, removedEntries: entryCount.n });
    }

    const body = await readJson(request);
    const name = String(body.name || "").trim().slice(0, 40);
    const tag = String(body.tag || "").trim().slice(0, 20);
    const rank = String(body.rank || "").trim().slice(0, 20);
    const category = String(body.category || "").trim().slice(0, 20);
    const capacity = Math.min(MAX_CLAN_CAPACITY, Math.max(1, Number.parseInt(body.capacity, 10) || clan.capacity));
    const time = String(body.time || "").trim().slice(0, 60);
    const requirement = String(body.requirement || "").trim().slice(0, 300);
    if (!name || !tag || !rank || !category || !time || !requirement) {
      return json({ error: "存在必填项为空" }, 400);
    }
    const update = stmt(
      db,
      `UPDATE clans SET name = ?, tag = ?, rank = ?, category = ?, capacity = ?, time = ?, requirement = ?
       WHERE id = ? AND ? >= (SELECT COUNT(*) FROM entries WHERE clan_id = ? AND role = 'main')`,
      name, tag, rank, category, capacity, time, requirement, clanId, capacity, clanId
    );
    const results = await batch(db, [
      update,
      logStatement(db, "EDIT", name, `${actor.name}更新了部落信息`, actor.name, actor.token, Date.now(),
        JSON.stringify({
          id: clanId,
          before: { name: clan.name, tag: clan.tag, rank: clan.rank, category: clan.category, capacity: clan.capacity, time: clan.time, requirement: clan.requirement },
          after: { name, tag, rank, category, capacity, time, requirement }
        })),
      revStatement(db)
    ]);
    if (!(results[0]?.meta?.changes > 0)) {
      const count = await first(db, "SELECT COUNT(*) AS n FROM entries WHERE clan_id = ? AND role = 'main'", clanId);
      return json({ error: `正选上限不能小于当前已报名人数（${count.n}）` }, 409);
    }
    return json({ ok: true });
  }

  if (path === "/api/reset") {
    const body = await readJson(request);
    const pageId = body.pageId ? String(body.pageId) : MAIN_PAGE_ID;
    const actor = pageActor(pageId);
    if (!actor) return json({ error: "没有操作权限" }, 403);
    const clanRows = await all(db, "SELECT * FROM clans WHERE page_id = ? ORDER BY sort ASC", pageId);
    const clanIds = new Set(clanRows.map(clan => clan.id));
    const entryRows = await all(db, "SELECT id, clan_id, role, name FROM entries");
    const scoped = entryRows.filter(entry => clanIds.has(entry.clan_id));
    const hasData = scoped.length > 0;
    const entryIds = scoped.map(entry => entry.id);
    const now = Date.now();
    // 归档保留 meta（与历史归档结构一致），并记录归属页面，便于区分主界面与各页面。
    const settingRows = await all(
      db,
      "SELECT key, value FROM settings WHERE key IN ('mainTitle', 'subTitle', 'mainLabel', 'mainContent', 'fontFamily', 'fontScale', 'texts')"
    );
    const setting = Object.fromEntries(settingRows.map(row => [row.key, row.value]));
    const pageRow = pageId === MAIN_PAGE_ID
      ? null
      : await first(db, "SELECT title FROM custom_pages WHERE id = ?", pageId);
    const meta = {
      mainTitle: pageRow ? (pageRow.title || "") : (setting.mainTitle || ""),
      subTitle: setting.subTitle || "",
      mainLabel: setting.mainLabel || "",
      mainContent: setting.mainContent || "",
      fontFamily: setting.fontFamily || "",
      fontScale: setting.fontScale || "1",
      texts: parseTexts(setting.texts)
    };
    const statements = [];
    if (hasData) {
      const archiveClans = clanRows.map(clan => {
        const rows = scoped.filter(entry => entry.clan_id === clan.id);
        return {
          id: clan.id,
          name: clan.name,
          tag: clan.tag,
          rank: clan.rank,
          category: clan.category,
          capacity: clan.capacity,
          time: clan.time,
          requirement: clan.requirement,
          players: rows.filter(entry => entry.role === "main").map(entry => ({ id: entry.id, text: entry.name })),
          subs: rows.filter(entry => entry.role !== "main").map(entry => ({ id: entry.id, text: entry.name }))
        };
      });
      statements.push(stmt(
        db,
        "INSERT INTO archives(period, created_at, payload) VALUES(?, ?, ?)",
        pageId === MAIN_PAGE_ID ? (setting.mainTitle || new Date(now).toISOString().slice(0, 7)) : (pageRow?.title || `页面 ${pageId}`),
        now,
        JSON.stringify({ pageId, meta, clans: archiveClans })
      ));
    }
    statements.push(
      stmt(db, "DELETE FROM entries WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(entryIds)),
      logStatement(
        db,
        "REMOVE",
        pageId === MAIN_PAGE_ID ? "全部部落" : "本页部落",
        `${actor.name}清空了${pageId === MAIN_PAGE_ID ? "主界面" : "本页面"}所有报名名单（已自动归档）`,
        actor.name,
        actor.token,
        now,
        JSON.stringify({ pageId, clans: clanRows.length, removedEntries: entryIds.length, archived: hasData })
      ),
      revStatement(db)
    );
    await batch(db, statements);
    return json({ ok: true, archived: hasData });
  }

  return json({ error: "not found" }, 404);
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env);
  } catch (error) {
    console.error("Worker API error:", {
      message: error?.message,
      stack: error?.stack,
      url: request?.url,
      method: request?.method
    });

    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    return json({ error: "服务器内部错误" }, 500);
  }
}
