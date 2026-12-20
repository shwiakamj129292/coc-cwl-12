-- 页面段位：每个自定义页面可自带一套段位选项（JSON 数组，结构 [{value,label,color}]）。
-- 站点所有者与被分配该页面的管理者（拥有「增删改页面数据」权限）可维护，仅影响本页面的填报表与记录，
-- 不会改动全局段位库（settings.rankOptions）与其他页面。
-- 说明：运行时 ensureSchema 也会自动补这一列（幂等），本文件用于手动迁移留档。
ALTER TABLE custom_pages ADD COLUMN rank_options TEXT NOT NULL DEFAULT '[]';
