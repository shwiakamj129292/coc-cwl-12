-- 本页字体：每个自定义页面可自定义字体栈（font_family）与字号（font_scale）。
-- 留空表示跟随全站字体设置（站点所有者在「字体设置」里配置的那套）。
-- 站点所有者，或被分配到该页面的管理者，都可以在「本页设置」里修改本页字体。
ALTER TABLE custom_pages ADD COLUMN font_family TEXT NOT NULL DEFAULT '';
ALTER TABLE custom_pages ADD COLUMN font_scale TEXT NOT NULL DEFAULT '';
