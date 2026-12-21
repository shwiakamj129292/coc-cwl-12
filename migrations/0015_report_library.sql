-- 0015：把设备上报的游戏库改造成「可展示在某个自定义页面 + 可人工标注」。
--   1) report_devices.page_id：该设备的游戏库归属哪个页面（'main' = 主页面 / 后台汇总）。
--   2) report_games 增加人工标注列：状态 / 备注 / 评价 / 评分（网页上维护）。
--      说明：上报同步只更新「上报字段」（title / engine / source / installed / cover_url /
--      playtime_ms / last_played_at），**不会覆盖** status / note / review / rating，
--      所以你在网页里写的标注会一直保留。
-- 可安全重复执行（列已存在时报错可忽略）。

ALTER TABLE report_devices ADD COLUMN page_id TEXT NOT NULL DEFAULT 'main';

ALTER TABLE report_games ADD COLUMN status TEXT NOT NULL DEFAULT '';
ALTER TABLE report_games ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE report_games ADD COLUMN review TEXT NOT NULL DEFAULT '';
ALTER TABLE report_games ADD COLUMN rating INTEGER NOT NULL DEFAULT 0;
