-- 0018：游戏库人工标注从「单值状态」升级为「多标签」。
-- report_games.tags：一条游戏可同时打多个标签（如「已通关」+「已卸载」），逗号分隔。
--   合法标签：playing / cleared / uninstalled / deleted。
-- 取代旧版单值 status 列；上报同步只写 cover_url 等上报字段，不会覆盖 tags。
-- 可安全重复执行（列已存在时报错可忽略）。

ALTER TABLE report_games ADD COLUMN tags TEXT NOT NULL DEFAULT '';

-- 把旧库里的单值 status 迁成 tags，并清空 status（只迁一次）。
UPDATE report_games SET tags = status, status = ''
WHERE tags = '' AND status IS NOT NULL AND status <> '';
