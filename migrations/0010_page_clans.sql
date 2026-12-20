-- 部落按页面隔离：每个页面各自拥有独立的部落与报名数据，互不影响。
-- 既有部落归属主页面（page_id = 'main'，主页面不在 custom_pages 中，用保留 id 表示）。
ALTER TABLE clans ADD COLUMN page_id TEXT NOT NULL DEFAULT 'main';

CREATE INDEX IF NOT EXISTS idx_clans_page ON clans(page_id, sort);
