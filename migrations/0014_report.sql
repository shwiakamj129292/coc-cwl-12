-- 0014：设备上报（把多台手机 / 平板的游戏库汇总到本站）
-- 每台设备一个上报令牌（#R- 开头），随请求头 x-report-token 提交；
-- 上报内容为「整库快照」：游戏名、引擎、封面地址、安装状态、游玩时长。
-- 服务端与上一次快照对比：新出现的记为 installed（新下载/首次出现），
-- 消失的记为 uninstalled（已卸载/移除），历史事件写入 report_events。
-- 可安全重复执行。

-- 上报设备：站点所有者创建、可停用 / 删除；token 是设备的稳定身份。
CREATE TABLE IF NOT EXISTS report_devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',        -- 设备名（如「小米平板」「我的手机」）
  token TEXT NOT NULL,                  -- 上报令牌（#R- 开头），随请求头 x-report-token 提交
  enabled INTEGER NOT NULL DEFAULT 1,   -- 1 启用 / 0 停用（停用后上报被拒）
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL DEFAULT 0, -- 最近一次带令牌的请求时间
  last_sync_at INTEGER NOT NULL DEFAULT 0  -- 最近一次成功上报时间
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_report_devices_token ON report_devices(token);

-- 游戏库（当前状态，按「设备 + 游戏 key」唯一）：
-- key 由客户端生成且稳定（如游戏目录路径 / 安卓包名），用于跨次上报对齐同一游戏。
CREATE TABLE IF NOT EXISTS report_games (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,              -- 归属设备
  game_key TEXT NOT NULL,               -- 客户端稳定标识
  title TEXT NOT NULL DEFAULT '',       -- 游戏名
  engine TEXT NOT NULL DEFAULT '',      -- 引擎（如 tyranor / renpy / 安卓应用）
  source TEXT NOT NULL DEFAULT '',      -- 数据来源（如 scanner / tyranor / app）
  installed INTEGER NOT NULL DEFAULT 1, -- 1 当前存在（已下载/已安装）/ 0 已消失
  cover_url TEXT NOT NULL DEFAULT '',   -- 封面 / 图标地址
  playtime_ms INTEGER NOT NULL DEFAULT 0, -- 累计游玩时长（毫秒）
  last_played_at INTEGER NOT NULL DEFAULT 0, -- 最近一次游玩时间
  first_seen_at INTEGER NOT NULL,       -- 本站首次见到该游戏的时间
  last_seen_at INTEGER NOT NULL,        -- 最近一次出现在上报里的时间
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_report_games_device_key ON report_games(device_id, game_key);
CREATE INDEX IF NOT EXISTS idx_report_games_device ON report_games(device_id, installed);

-- 安装 / 卸载事件（追加写入，用于「什么时候新下载 / 什么时候卸载」历史）。
CREATE TABLE IF NOT EXISTS report_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  time INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  game_key TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,                   -- 'installed'（新出现）/ 'uninstalled'（消失）
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_report_events_time ON report_events(time);
CREATE INDEX IF NOT EXISTS idx_report_events_device ON report_events(device_id, time);
