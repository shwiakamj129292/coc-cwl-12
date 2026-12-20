-- 管理者（次级管理员）：由管理员通过「管理者管理」创建 / 授权。
-- 用户名（name）由系统随机生成，管理者可自行改成更好辨认的名字；
-- 密码由管理员设置、管理者也可自行修改，管理员可在管理面板查看用户名与密码。
-- password_hash 用于登录校验；password_enc 为可解密副本，仅供管理员查看。
-- permissions / page_ids 决定管理者能操作哪些功能与页面（越权请求会被服务端拒绝）。
-- tag 是「特别标签」（如 #MGR-A1B2C3）：管理者自己看不到，只在管理员可见的记录里出现。
CREATE TABLE IF NOT EXISTS managers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_enc TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  permissions TEXT NOT NULL DEFAULT '[]',
  page_ids TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_managers_name ON managers(name);

-- 管理者会话：与管理员会话分开存放，避免把管理者令牌误判为管理员。
CREATE TABLE IF NOT EXISTS manager_sessions (
  token TEXT PRIMARY KEY,
  manager_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
