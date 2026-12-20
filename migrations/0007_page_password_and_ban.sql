-- 页面访问密码 + 管理者封禁。
-- 页面访问密码：可选开启，开启后非站点所有者、非该页面管理者须输入密码才能查看页面内容与数据。
--   page_password_enabled 为开关；page_password_hash 为密码的 PBKDF2 存储串（空串表示未设置）。
-- 管理者封禁：disabled=1 表示被站点所有者停用，其会话立即失效且无法再登入。
-- 说明：运行时 ensureSchema 也会自动补这些列（幂等），本文件用于手动迁移留档。
ALTER TABLE custom_pages ADD COLUMN page_password_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE custom_pages ADD COLUMN page_password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE managers ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;
