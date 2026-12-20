-- 页面本数：每个自定义页面可自带一套「本数」选项（JSON 字符串数组，如 ["19本","18本"]）。
-- 每个自定义页面各自一份，管理者（拥有「增删改页面数据」权限）与站点所有者均可维护。
-- 说明：运行时 ensureSchema 也会自动补该列（幂等），本文件用于手动迁移留档。
ALTER TABLE custom_pages ADD COLUMN th_options TEXT NOT NULL DEFAULT '[]';
