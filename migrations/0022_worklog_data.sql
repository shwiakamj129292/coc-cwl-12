-- 工作记录页附带的「财务 / 健康」数据（JSON，随云端同步）。
--
-- 手动开销 / 每月固定开销 / 储蓄目标 / 之前存款与债务 / 大件购买目标 / 身体档案 /
-- 睡眠记录 / 月度目标，原先只存在浏览器本机、按设备令牌隔离，换设备或清缓存即丢失
-- （例如「后来想起来补录的 1 号油费 RM5」）。现改为按「页面 + 数据类型」各存一行，
-- 登录同一账号的任何设备共用同一份，杜绝丢失，并让「每月汇总 / 当月储蓄 / 每月全部开销」
-- 始终基于完整数据计算。
--
-- 形如：
--   ('worklog', 'expenses', '[{"id":"e1","date":"2027-01-01","category":"油费","amount":5,"note":""}]', 1700000000000)
--   ('worklog', 'finance',  '{"prior":12000,"debt":3000,"updatedAt":1700000000000}', 1700000000000)
-- 说明：
--   page_id   所属页面 id（保留页为 worklog）。
--   kind      数据类型，仅接受：
--             expenses | fixed | savings-goal | finance | purchases | body | sleep | target
--   data      序列化后的 JSON（单条 <=200000 字节，数组类按上限截断保留最近的部分）。
--   updated_at 最近一次写入时间（毫秒）。
-- 主键 (page_id, kind)：同一页面同一类型只保留一行，写入即 upsert 覆盖。
CREATE TABLE IF NOT EXISTS worklog_data (
  page_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (page_id, kind)
);
