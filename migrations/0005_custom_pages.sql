-- 自定义页面：主界面之外可无限新增的页面，每页可设置「公开」或「仅站点所有者」访问。
-- 用途示例：给外人报名联赛用的公开报名页、只给自己看的私人记录页、填报表、记录游玩状态等。
CREATE TABLE IF NOT EXISTS custom_pages (
  id TEXT PRIMARY KEY,
  sort INTEGER NOT NULL,
  title TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '',
  access TEXT NOT NULL DEFAULT 'public',      -- public 公开 / admin 仅站点所有者
  content TEXT NOT NULL DEFAULT '',           -- 站点所有者自定义正文（纯文本，换行保留）
  form_enabled INTEGER NOT NULL DEFAULT 0,    -- 是否开启“填报表/数据录入”
  fields TEXT NOT NULL DEFAULT '[]',          -- 表单字段定义 JSON：[{key,label,type,options?}]
  submit_access TEXT NOT NULL DEFAULT 'public', -- 谁能提交：public 公开 / admin 仅站点所有者
  created_at INTEGER NOT NULL
);

-- 页面下录入的数据行（表单提交 / 记录）。
CREATE TABLE IF NOT EXISTS page_items (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL,
  data TEXT NOT NULL,                         -- JSON：{字段key: 值}
  owner_token TEXT NOT NULL,                  -- 提交者设备令牌（站点所有者提交为 #ADMIN）
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_page_items_page ON page_items(page_id, created_at);
