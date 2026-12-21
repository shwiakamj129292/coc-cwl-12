-- 0017：网站端「按名字搜封面」手动指定的封面。
-- report_games.cover_override：网页上从 VNDB / 未萌 / Bangumi / Steam 挑的封面。
-- 上报同步只写 cover_url，**不覆盖** cover_override，所以手动挑的封面会一直保留；
-- 清空该列（传空字符串）即恢复为手机上报的封面。
-- 可安全重复执行（列已存在时报错可忽略）。

ALTER TABLE report_games ADD COLUMN cover_override TEXT NOT NULL DEFAULT '';
