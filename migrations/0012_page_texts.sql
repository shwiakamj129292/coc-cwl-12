-- 本页文案：每个自定义页面可自定义本页的术语与文字（键 -> 文本），
-- 例如把页面里的「部落」改成「galgame记录」等。
-- 未覆盖的键会依次回落到站点的全站文案与元素自带默认文案。
-- 站点所有者，或被分配到该页面的管理者，都可以在气泡 →「本页工具 → 本页文案」里修改。
ALTER TABLE custom_pages ADD COLUMN texts TEXT NOT NULL DEFAULT '{}';
