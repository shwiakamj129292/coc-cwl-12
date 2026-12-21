-- 0016：把「扫描错误 / 不是 galgame」的游戏从游戏库里移除。
-- 采用软删除（hidden=1）而非物理删除：整库上报会重新写入条目，
-- 而隐藏标记不会被上报同步覆盖，所以移除后不会再次出现；传 hidden=0 即可恢复。
-- 可安全重复执行（列已存在时报错可忽略）。

ALTER TABLE report_games ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
