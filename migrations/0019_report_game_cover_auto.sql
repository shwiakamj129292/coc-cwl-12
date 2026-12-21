-- 0019：游戏库「自动补全封面」。
-- report_games.cover_auto：网站自动从各来源搜到并挑出的封面，优先级最低。
-- 封面优先级：cover_override（网页手动挑）> cover_url（手机上报）> cover_auto（网站自动）。
-- 上报同步只写 cover_url，不会覆盖 cover_auto / cover_override。
-- 可安全重复执行（列已存在时报错可忽略）。

ALTER TABLE report_games ADD COLUMN cover_auto TEXT NOT NULL DEFAULT '';
