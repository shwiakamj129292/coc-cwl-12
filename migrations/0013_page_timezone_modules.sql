-- 本页时区 + 本页功能模块开关。
--
-- 1) timezone：每个自定义页面可单独设一个 IANA 时区名（如 Asia/Kuala_Lumpur）。
--    留空表示跟随站点默认时区（站点也没设则默认马来西亚 Asia/Kuala_Lumpur）。
--    站点所有者可在「站点时区」里改站点默认；被分配到该页面的管理者可在
--    「本页时区」里把本页设为自己国家地区的时间。
--
-- 2) modules：本页功能模块开关（JSON）。目前支持：
--    {"league": true, "war": true}
--    - league：联赛报名倒计时（每月 1 号 16:00 开放报名、3 号 16:00 结束）。
--    - war：部落战可开时间（报名窗口内显示「被联赛报名占用中」，其余时间可开）。
--    默认关闭，由站点所有者 / 页面管理者在气泡里按页开启。
ALTER TABLE custom_pages ADD COLUMN timezone TEXT NOT NULL DEFAULT '';
ALTER TABLE custom_pages ADD COLUMN modules TEXT NOT NULL DEFAULT '{}';
