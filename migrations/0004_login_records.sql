-- 0004：登入情况记录
-- 记录每一次站点所有者登录（成功 / 失败）与普通访客访问本站（领取设备令牌）的情况，
-- 供站点所有者在「认证与修改审计 → 登入记录」里查看。可安全重复执行。

CREATE TABLE IF NOT EXISTS login_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  time INTEGER NOT NULL,
  kind TEXT NOT NULL,          -- 'admin'（站点所有者登录）| 'visitor'（访客访问本站）
  success INTEGER NOT NULL,    -- 1 成功 / 0 失败；访客访问恒为 1
  ip TEXT NOT NULL,            -- 来源 IP
  user_agent TEXT NOT NULL,    -- 浏览器 / 设备标识
  detail TEXT NOT NULL,        -- 补充说明（如设备令牌、失败原因）
  token TEXT NOT NULL DEFAULT '' -- 设备令牌：把「谁登入」与「谁报名 / 改了什么」绑定起来
);
CREATE INDEX IF NOT EXISTS idx_login_records_time ON login_records(time);

-- 兼容已建过旧版（无 token 列）表的数据库：补上 token 列，重复执行会因列已存在而报错，忽略即可。
-- ALTER TABLE login_records ADD COLUMN token TEXT NOT NULL DEFAULT '';
