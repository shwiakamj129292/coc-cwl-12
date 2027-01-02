# 多端记录 · 自助建站 · 报名收集

> 一套**免费开源、可自部署**的「多端记录 + 自助建站 + 在线收集」平台：把多台设备的记录（如游戏库存清单）**多端同步**到网页上集中标注；**人人可自助建页**，用 10 种通用模块自由拼装成待办 / 记账 / 打卡 / 表格 / 看板……；报名 / 填表 / 接龙只是其中一种用法——**功能换个名字就能用于任意场景**。

## 核心亮点

- **多端记录 · 多端同步**：配合采集 App，把多台手机 / 平板的记录（游戏**整库清单**）同步到一个页面；自动对齐安装 / 卸载变化，可在网页上打多标签、评分、备注、评价，并支持多来源搜封面与自动补全封面。
- **自助建站 · 无限自定义页面**：任何人都能**自己建页**并自动获得该页的管理账号；主界面之外可无限新增页面，每页的段位 / 本数 / 列表 / 文案 / 字体 / 时区彼此独立，互不影响。
- **通用自定义模块引擎**：**10 种模块类型**（待办 / 打卡计数 / 表单录入 / 笔记 / 链接收藏 / 表格 / 目标进度 / 图集 / 数据看板 / 图文说明）+ **开箱即用的模板库**，把任意页面拼成你的小工具台，全程不改代码。
- **在线收集 / 报名 / 填表**：报名、接龙、填报表、统计表——参与者自己填，自动汇总名单、段位、本数与归属，支持替补、当期归档与微信群批量导入。
- **多人分页管理 + 三档权限**：每个页面可分配独立管理账号，各自只管理自己名下的页面；管理员还能用**「菜单与权限」**决定每个功能给访客 / 管理者 / 管理员谁看、归哪组、排第几（**存云端、全站生效**），并有**「工具台」**命令面板一键调用。
- **内置实用页**：游戏库（设备上报 / 封面 / 标签标注）、欠钱记录（谁欠我钱 · 谁的钱放我这）、工作记录等，开箱即用。
- **免费开源 · 可自部署**：基于 Cloudflare Workers + D1，一键部署；也可 Docker 自托管。

> **线上地址（这两个都是可以分享给群友的真实链接；GitHub 仓库页 / GitHub Pages 都不是。）**
>
> - **国内友好入口（推荐，群友在国内优先发这个）：<https://coccwlarn09.de5.net/>**
> - **全球默认入口：<https://coc-cwl.arn09.workers.dev/>**
>
> 两个入口指向**同一个 Worker、同一份 D1 数据**，页面与报名数据完全一致，可随意切换、互相访问。
> 之所以有两个，是因为 `*.workers.dev` 这个域名在国内经常被 DNS 污染 / 间歇性打不开；给 Worker 再绑一个自定义域名后走 Cloudflare 普通边缘节点，国内可达性好很多。**向国内群友分享时给自定义域名，海外用户给 `workers.dev` 均可。**

使用 Cloudflare Workers Static Assets + Worker Modules + D1。页面和云端 API 共用一个入口（自定义域名或默认的 `workers.dev` 都行）；D1 在服务端持久保存页面 / 记录 / 报名数据，不需要付费持久磁盘。Tailwind CSS 与 Font Awesome 在构建时打包为本站静态资源，不依赖第三方 CDN。

## 用途：不止报名，任何「多端记录 / 自助建站 / 在线收集」都能用

本站的定位是**「多端记录 · 自助建站 · 报名收集」**——核心是三件事：**把记录多端同步上来集中看**、**人人可自助建页并用模块自由拼装**、**在线收集 / 报名 / 填表**。为此它天生就支持：

- **多端记录（重点）**：把多台手机 / 平板的记录整库清单**多端同步**到一个页面，自动对齐增删变化，可打多标签、评分、备注、评价，还能搜封面与自动补全封面；
- **自助建站（重点）**：任何人可自己建页并成为该页管理者；用 10 种通用模块与模板库自由拼装（待办、记账、打卡、表格、看板……），把页面变成任意用途的小工具台；
- **在线收集 / 报名（重点）**：在线报名、报名接龙、填报表——参与者自己填，自动汇总名单、段位、本数与归属，支持替补、当期归档、微信群批量导入；
- **通用记录 / 收集**：进度、段位、装备、成就、每日打卡，收集群友信息、排班表、统计表；
- **多人分页**：任何需要「多人分页登记 + 集中维护」的用途都能套用。

本站最初是为「部落冲突联赛报名」写的，这只是一个预设场景，也只是众多用法之一；整套功能**换个名字（甚至换掉全部术语）就能用于任意场景**，主界面之外还可无限新增彼此独立的自定义页面。

**旁白**：主界面是固定的「联赛报名」结构；除此之外可以无限新增「自定义页面」，每个页面彼此完全独立（各自的段位 / 本数 / 部落 / 记录 / 字体，互不影响，也不会改动主界面）。

## 使用入门：功能入口都在「气泡」里

打开线上地址后，屏幕上会**飘着气泡——这就是本站唯一的操作入口**。点一下气泡，就会从顶部展开对应的**功能菜单**（「选择页面」「生成群简报」「创建我的页面」「特效」切换等都在里面）；点面板以外的任意处即可收起。

气泡的**颜色代表身份**，点开任意一颗气泡即可展开属于该身份的功能菜单：

| 气泡 | 颜色 | 谁会看到 | 能做什么 |
|---|---|---|---|
| 访客 | 青 | 所有人（默认就有） | 切换页面、**生成群简报**、设置**我的时区**、**创建自己的页面**、登录 |
| 管理者 | 湖绿 | 拿到某个页面管理账号的人 | 访客的全部功能，外加自己名下页面的**「本页工具」**（详见下文） |

> 气泡在屏幕空白处轻轻飘着，位置随机、每次刷新可能不同，记住颜色即可。
> 只是来报名 / 填表的普通群友，用「访客」气泡就够了；「管理者」气泡只在你拿到某个页面的管理账号后才会出现，且只作用于你自己的页面。

**气泡菜单按「功能大类」分组**：面板里的功能不再是零散一堆，而是归入 **页面 / 导航、内容 / 外观、数据 / 记录、系统 / 管理、我的** 五个大类，找东西更快。每个功能还能在气泡的「菜单自定义」里**改分组、调上下位置**（设置只存本机），把常用的放到顺手的位置。三档气泡都有一颗**「工具台」**（命令面板）：搜索并一键调用你当前身份可见的全部功能；管理员还能用**「菜单与权限」**决定每个功能给访客 / 管理者 / 管理员谁看、归哪组、排第几（**存云端、全站生效**）——详见下文「菜单与权限 · 工具台」。

**自定义中心**：气泡里的「自定义中心」是**一站式的页面 / 模块管家**——列出你名下的页面，随时新建页面、增删改里面的自定义模块（支持模板库），不用来回翻各个入口。管理员气泡里另有**「建页向导」**，分步走完即可建出一个带模块的新页面。

**顶部实时时钟**：界面最上方正中间有一枚每秒跳动的时钟，显示当前时间并标注时区。点它即可设置「我的时区」（气泡里也有「我的时区」按钮）——只影响你自己看到的时钟 / 同步时间显示。**联赛报名时间固定锚定马来西亚（Asia/Kuala_Lumpur）：每月 1 号 16:00 开放、3 号 16:00 结束**，这个绝对时刻不随任何时区设置漂移。未自设时区时，一律按默认的马来西亚（MYT）显示。

**功能模块（气泡里按页开启，默认关闭）**：可在气泡里开启「联赛倒计时」与「部落战状态」两个卡片——前者显示距离开放 / 结束报名还有多久，后者在报名窗口内显示「被联赛占用中，暂不能开」并倒计时到恢复，其余时间显示「现在可开」并倒计时到下次占用。

## 页面管理者的「本页工具」

当有人把某个页面的管理账号交给你（或你自己创建页面时自动获得），屏幕上会多出一颗**湖绿「管理者」气泡**。点开它，除访客的全部功能外，还多出**「本页工具」**——其中每个按钮都**只对自己名下的页面生效**，看不到也改不了别人的页面：

- **我的账号**：修改自己的用户名 / 密码；
- **报名记录**：查看本页的全部报名明细；
- **本页设置**：改本页标题、图标、正文，并开启「数据填报表」；
- **字体设置**：本页字体与字号；
- **本页文案**：把本页的术语换成你想要的说法（例如把「部落」改成「游戏记录」），只影响本页；
- **本页段位管理 / 本页本数管理**：维护本页可选的段位、本数选项；
- **本页新增部落 / 本页微信群导入**：维护本页部落列表，或从微信群文本批量导入；
- **报名绑定**：查看 / 调整本页报名与部落的归属关系；
- **清空本页报名**：清空本页当期报名（清空前自动归档，删除需二次确认）；
- **页面访问密码**：给本页设置访问密码，只有拿到密码的人才能查看内容；
- **本页时区**：设置本页默认显示的时区（个人如自设时区则优先个人）；
- **联赛倒计时 / 部落战状态**：在本页开关这两个功能卡片。

每个页面彼此完全独立：你的段位、本数、部落、文案、字体、时区都只在你的页面里生效，不会改动主界面，也不影响别人的页面。

## 自定义模块（Custom Blocks）

除内置功能外，每个页面（以及主界面）都可以自由拼装若干**通用自定义模块**，把页面变成你自己的小工具台。模块同样是选题式的，不需要写代码。

**内置 10 种模块类型**（`type`）：

- **todo（待办清单）**：勾选式待办列表，每项有文本与「已完成」状态；
- **counter（打卡计数）**：一个可加减的数值（支持负数与小数），配单位与备注，用来记「跑步次数」「喝水量」之类；
- **form（表单录入）**：先定义字段（文本 / 数字 / 日期 / 下拉），再逐条录入数据行；
- **notes（笔记）**：一段较长的纯文本，写备忘、心得；
- **links（链接收藏）**：一组带图标的外链快捷入口；
- **table（表格）**：先定义列，再逐行填写单元格，适合做简单的统计表；
- **progress（目标进度）**：一组带「当前值 / 目标值」的进度条，就地加减数值；
- **gallery（图集）**：一组图片（只放行 http(s) 地址，其余一律不渲染），带说明文字；
- **stats（数据看板）**：一组「标签 + 数值」指标卡，快速陈列关键数字；
- **rich（图文说明）**：支持标题（`#` / `##` / `###`）、列表（`-` / `*`）、**粗体**与自动链接的轻量富文本说明块。

**模块模板库**：新建 / 编辑模块时，气泡里直接提供一批**开箱即用的模板**（待办清单、每日打卡、购物清单、每周计划、记账本、收支流水、目标进度、学习计划、链接合集、信息登记表、报名登记、库存表、通讯录、数据看板、数据对比、图集、图文说明…），点一下即可套用，再改标题与内容即可，无需从零搭。

**可视化建页向导**：气泡里的「建页向导」可**分步建一个新页面**——填标题 / 图标 / 访问范围，边建边加模块（同样支持模板库），最后一步落库。全程不改代码。

**配置存哪**：模块数据全部随云端同步、**按页隔离**——某个页面的模块只在那个页面生效，不会影响其它页面。主界面的模块单独保存在全局设置 `settings.mainBlocks` 里。服务端只保存**已清洗过**的规范数据：未知类型会被整块丢弃，超长文本会被裁剪，非法 / 重复的 id 会被修正，数字字段会安全解析（详见 `sanitizePageBlocks`）。前端读取时按同一份契约解析即可。

**模块的数据契约**（服务端 `sanitizePageBlocks` 输出、前端按同结构渲染）：

```
[{ id: string, type: string, title: string, config: object }]   // 最多 40 个模块
```

- `id`：`^[A-Za-z0-9_-]{1,40}$`；非法会被重新生成为 `b_` + 4 位随机十六进制，重复则去重；
- `type`：`todo | counter | form | notes | links | table | progress | gallery | stats | rich`，不在白名单内整块丢弃；
- `title`：去空白后 ≤60 字符；
- `config`：按类型各自清洗（`todo.items` ≤100、`form.fields` ≤8 / `records` ≤500、`links.items` ≤50、`table.columns` ≤8 / `rows` ≤500、`progress.items` ≤30、`gallery.items` ≤60、`stats.items` ≤30、`rich.text` ≤4000 等）。

### 如何自己新增一种模块类型

三种角色各加一处即可，前后端约定好 `type` 名称与 `config` 结构：

1. **后端**（`functions/api/[[path]].js` 的 `sanitizePageBlocks`）：把新 `type` 加进 `PAGE_BLOCK_TYPES` 白名单，并在 `sanitizeBlockConfig` 里为它写一段 config 清洗逻辑（未知字段忽略、数字用 `num()` 安全解析、文本用 `blockStr()` 截断）。
2. **前端注册表**（`index.html` 的 `PAGE_BLOCK_TYPES`）：登记该类型的名称、默认 `title` 与默认 `config`，供「添加模块」菜单和新建时使用。
3. **渲染函数 + 编辑器**：为该类型实现一个渲染函数（把 `config` 画成卡片）和一个编辑面板（读写 `config`），挂到注册表上即可，随页面保存走同一套 `blocks` 同步。

新增类型后记得为 `sanitizeBlockConfig` 补一条对应的测试（见 `tests/pages-api.test.cjs` 中的 `page blocks:` 用例）。

**模块扩展注册表（约定）**：新增一种模块类型只需登记一处（前端 `PAGE_BLOCK_TYPES` + 后端白名单），「添加模块」菜单、建页向导、模板库都会自动收录它；新增一个**气泡功能**同样只需在 `renderManagerPanel()` 里用 `add(group, key, label, html)` 登记一次，它就会自动进入气泡菜单、**菜单与权限**配置表、**工具台**可搜索清单——不需要在别处再维护第二份功能清单。

## 菜单与权限 · 工具台：把气泡功能全权自定义

气泡里「谁看得到什么」不再写死，管理员可以完全自定义，**配置存云端、全站生效**（随 `settings` 同步，所有人看到一致）。

- **三档可见性（权限矩阵）**：每个功能项都能勾选「**访客 / 管理者 / 管理员**」是否可见。于是既能把管理者 / 管理员专属功能**下放给访客**，也能把某些功能从某档**隐藏**。
- **分组与顺序**：每个功能项还能改挂到别的**功能大类**（页面 / 导航、内容 / 外观、数据 / 记录、系统 / 管理、我的）并上下调位。
- **按页菜单自定义**：配置分「**全局默认**」与「**当前页面**」两级——可给整站定一套，再对某个页面单独覆盖（页级优先）。
- **入口**：管理员气泡 →「系统 / 管理」里的**「菜单与权限」**。里面勾选角色、选分组、排顺序，点「保存到云端」即全站生效。
- **工具台 / 命令面板**：三档气泡都有一颗**「工具台」**——像命令面板一样**搜索并一键调用当前身份可见的全部功能**（输入关键词过滤，回车直接执行第一条），不必一层层翻菜单。它只列出你**当前身份可见**的功能，权限之外的功能自然不会出现。

`menuConfig` 数据契约（服务端 `sanitizeMenuConfig` 输出）：

```
{
  groups: string[],                                   // 功能大类顺序（gid ∈ nav|content|data|system|me）
  order: string[],                                    // 功能项 key 顺序（去重，≤300 项）
  itemGroups: { [key]: gid },                         // 某项覆盖所属大类
  itemRoles: { [key]: { visitor?: bool, manager?: bool, admin?: bool } },  // 某项三档可见性（缺省按档位默认）
  pages: { [pageId]: { groups, order, itemGroups, itemRoles } }           // 页级覆盖（≤60 页）
}
```

服务端只保存**已清洗过**的规范数据：非法分组名丢弃、重复 key 去重、空角色对象不保留、空页面 id 丢弃、数量与长度都设上限。未配置任何内容时 `menuConfig` 为 `{}`，各功能按各自**默认档位**显示（与原行为一致）。


## 游戏库：把手机里的游戏汇总到网页上标注

本站内置一个「游戏库」，可以把多台手机 / 平板上的游戏**整库清单**汇总到网页上，集中查看与标注；没有采集 App 也能手动录入。

- **设备上报**：每台设备一个上报令牌（`#R-` 开头）。在「设备管理」里可改名、停用 / 删除，并指定「这台设备的游戏库归属哪个页面」；绑定到某页面后，只有该页面的管理者与你本人能看到。
- **多标签标注**：一条游戏可**同时打多个标签**（在玩 / 已通关 / 已卸载 / 已删除），并可写评分、备注、评价，还能**按标签筛选**查看。这些标注只保存在网站，手机下次上报**不会覆盖**。
- **封面（三级优先级，逐级回落）**：
  1. **网页手动挑的封面**（最高优先级）：点某条游戏的「搜封面」，从多个公开来源（Steam、Bangumi、VNDB、未萌 等）按名字搜索，挑一张即可，不会被上报同步冲掉；
  2. **手机上报的封面**：采集端自动匹配的封面；
  3. **网站自动补的封面**（最低优先级）：点「自动补全封面」，或打开「进库自动补」开关后每次进库自动跑——只给**还没有封面**的游戏，从各来源**同时搜索**，按**名字相似度 + 图片分辨率 + 来源可信度**挑出最优的一张；它只填空位，**绝不覆盖**上面两种封面。
- **手动添加游戏**：没有采集 App 也能用，直接在网页上录入游戏名、标签、封面等。
- **移除条目**：扫描错误 / 不是游戏的条目可以「移除」（软删除，不会被下次上报复原），需要时可随时恢复。

> 页面管理者只能看 / 管**自己名下页面**的游戏库（含「自动补全封面」）；跨页面的设备管理与全站汇总只对管理员开放。

## 欠钱记录：谁欠我钱 · 谁的钱放我这

内置一个「欠钱记录」页（保留 id = `debtlog`），用气泡菜单里的「欠钱记录」一键创建 / 打开，专用来记账：

- **两本账**：「别人欠我的钱」与「别人放在我这里的钱」，分别汇总未结清金额。
- **按人查看**：按姓名归组，点姓名展开该人的全部明细（金额 / 原因 / 日期），并显示每人「未结清 / 共」合计与条数。
- **快捷录入**：输入面板可填姓名、类型、金额、原因、日期；已出现过的人名会列成可点的小标签（也有输入联想），点一下直接填进姓名，再补金额与原因即可再记一笔。
- **结清与改删**：每条记录可标记「已结清」（不计入未结清合计）、修改或删除。

数据与普通页面一样存云端（`page_items`），跨设备同步；该页默认「仅管理员」，与「工作记录」页一致。

## 工作记录：工时收入 · 每月汇总 · 财务健康

内置一个「工作记录」页（保留 id = `worklog`），用气泡菜单里的「工作记录」一键创建 / 打开，用来记录每天的出发 / 回家时间、当日收入与油费保养等花费，并自动汇总：

- **每日记录**：早班 / 晚班出发与回家时间、当日收入、油费、保养维修、其他花费、备注；每一条都是普通页面记录，存云端 `page_items`，跨设备同步。
- **每月汇总 / 记录明细完全打通**：按月（或全部）统计工时、收入、油费保养等工作花费、手动开销、每月固定开销，自动算出**当月储蓄**（收入 − 全部开销）与净额；「油费 / 保养 / 其他」直接从每日记录自动归类，不必重复录入。**自己录入的开销**（已同步云端 `worklog_data`）与**每月固定开销**会同时计入「每月汇总」的数字，并在「记录明细」里逐条列出（工作日报 / 自己录入的开销 / 每月固定开销三类合并成一张列表，含统筹收入 / 花费 / 净额），做到收入、花费、净额处处一致。
- **财务 / 健康档案**：手动开销、每月固定开销（保险 / 房租 / 供车等）、储蓄目标、之前存款与债务、大件购买目标（含已存金额）、身体档案（身高体重 / BMI）、睡眠记录、月度目标。
- **数据不丢**：以上财务 / 健康数据**全部存云端** [`worklog_data`](migrations/0022_worklog_data.sql)（按「页面 + 数据类型」各一行，写入即 upsert），登录同一账号的任何设备看到的是**同一份**。以前这些数据只存在浏览器本机、按设备令牌隔离，换设备 / 清缓存 / 令牌刷新就会丢失（例如「后来想起来补录的 1 号油费」再也找不回）；升级后旧的本机数据会在首次打开时**一次性迁移上云**，之后无论在哪台设备补录都会出现在每月汇总里。
- **全部改动留痕（全能审计）**：管理员、该页管理者、访客对页面记录的新增 / 修改 / 删除，工作记录财务 / 健康数据的每一次变更，以及页面设置 / 模块的增删改，都会写入**审计日志**。每条日志除「谁、何时、增改删了什么」外，还会存一份**完整数据快照**（`logs.payload`，见 [`0023_logs_payload.sql`](migrations/0023_logs_payload.sql)），日后可据此核对、找回丢失的数据；「操作日志」支持按关键词（详情 / 部落 / 操作人 / 令牌 / 完整数据）与类型搜索、展开查看字段并一键复制 JSON。

## 你可能这样搜到它（关键词）

如果你想找「多端记录 / 自助建站 / 在线报名」的工具，很可能用的就是下面这些词——本站都能对上：

- **多端记录 / 多端同步**：多端记录、多端同步、多设备同步、记录同步、游戏库、游戏清单、游戏进度记录、游戏封面、游戏标签、通关记录、游戏收藏管理；
- **自助建站 / 通用模块**：自助建站、免费建站、自定义页面、通用模块、待办清单、记账、打卡、表格、数据看板、在线收集、信息收集表、名单汇总；
- **部落冲突**：部落冲突报名、部落冲突招人、部落冲突联赛、CWL 报名、CWL 报名表、联赛报名系统、部落冲突报名小程序 / 网页；
- **通用报名 / 收集**：在线报名、报名表、接龙报名、群报名、开黑报名、活动报名、填报表、统计表、排班表；
- **技术向**：Cloudflare Workers 应用、Cloudflare D1 示例、Serverless 建站、开源建站工具、可自部署工具、Tailwind CSS + daisyUI。

> 想让搜索引擎更快收录你自己的部署：把上面的 `coccwlarn09.de5.net` 换成你的域名，并把站点提交到 Google Search Console / Bing Webmaster / 百度搜索资源平台。

## 创建自己的页面

任何人都可以**自己创建一个独立页面**，用途随你定（报名、记录游戏进度、收集信息……），各页面彼此独立、互不影响，也不会改动主界面。

- **入口**：打开线上地址 → 点屏幕上飘着的「访客」气泡 → 功能菜单里的「创建我的页面」。
- **各页面的边界**：每个页面彼此独立，看不到也改不了别人的页面。

## Workers Git 部署

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)，进入 **Workers & Pages → D1 SQL Database**，新建数据库 `coc-cwl-signup`。
2. 打开新数据库的 **Console**，按顺序执行 `0001_init.sql`、`0002_storage_and_limits.sql`、`0003_redact_admin_session_logs.sql`、`0004_login_records.sql`，每项只执行一次。初始化数据包含 7 个部落和 44 条旧报名；后几个迁移用于启用令牌登记、IP 限流、清理旧日志并记录登入情况。
3. 进入 **Workers & Pages → Create application → Connect to Git**，选择本仓库和要部署的分支，使用 Workers Builds（不是 Pages）。
4. 构建设置使用 `npm run build`，部署命令使用 `npx wrangler deploy`。预览构建也使用 `npm run build`；仓库中的 `wrangler.jsonc` 会提供 Worker 入口、静态资源和 D1 绑定配置，输出目录为 `dist`。
5. D1 绑定由 `wrangler.jsonc` 的 `d1_databases` 统一声明（绑定名 `DB`、数据库名 `coc-cwl-signup`）。部署前请把其中的 `database_id` 改成第 1 步新建数据库显示的 ID；`npx wrangler deploy` 会自动带上该绑定，**无需**在 Dashboard 的 **Settings → Bindings** 再手动添加。
6. 在 **Settings → Variables and Secrets** 添加 Secret `ADMIN_PASSWORD`，设置一个强密码（部署者专用）。该 Secret 优先于数据库中的旧密码哈希，配置后即可用它以部署者身份登录。代码不内置默认密码；务必在分享网站前配置此 Secret。若使用 Secret，改密需在 Cloudflare 控制台更新 Secret。首次初始化若不设置 `ADMIN_PASSWORD`，必须先设置一次性 `ADMIN_SETUP_TOKEN` Secret；没有它时公开初始化接口会拒绝设置密码。
7. 打开 Cloudflare 提供的 `https://<项目名>.<子域名>.workers.dev`，这是分享给群友的报名链接。
8. **（可选，但国内强烈建议）** 给同一个 Worker 再绑一个**自定义域名**：Workers & Pages → 选中该 Worker → **Settings → Domains & Routes → Add → Custom Domain**，填入你自己的域名并按其提示完成 CNAME。绑定后，同一个站点就有两个入口（`workers.dev` + 你的域名），**数据互通、无需改代码**；向国内群友分享时优先给自定义域名（`*.workers.dev` 在国内常被污染 / 打不开）。

不要重复执行迁移；`0001_init.sql` 含初始化数据，重复执行会因主键重复而报错。

Cloudflare 免费 D1 单库上限为 500 MB，足够当前名单规模；免费计划也有请求额度，超额后需要等待额度重置或升级。详见 [D1 官方限制](https://developers.cloudflare.com/d1/platform/limits/)。

## 存储容量检测与数据库迁移

本版本新增了「存储容量」能力：部署者面板里会出现 **存储容量** 按钮，随时查看已用 / 服务器额度；
面板会**逐表列出全部数据的占用**（报名记录、审计日志、历史归档、设备令牌、部署者会话、登录尝试、限流记录、部落配置、系统设置），
使用率超过 50% 时系统会**自动从最旧记录开始清理**（3 个月内的记录永不删除），并在面板里告知"删了多少条、最早删到什么时候"，
同时会检测异常的大数据使用（如短时间内大量报名 / 日志）并提醒部署者。
每次清理还会顺带删除**已过期的部署者会话**与过期限流记录，避免这些临时表长期无界增长（过期即失效、即删，不影响正常登录与报名）。

首次部署新数据库时，按 `0001` ~ `0022` 顺序各执行一次。已有数据库只执行尚未运行的迁移：

1. [migrations/0002_storage_and_limits.sql](migrations/0002_storage_and_limits.sql)：创建 `device_tokens`（设备令牌签发登记）与 `rate_limits`（报名 / 取令牌的 IP 限速）并回填旧报名已绑定令牌。
2. [migrations/0003_redact_admin_session_logs.sql](migrations/0003_redact_admin_session_logs.sql)：清除历史操作日志中可能保存的部署者会话令牌。
3. [migrations/0004_login_records.sql](migrations/0004_login_records.sql)：创建 `login_records`（部署者登录 + 访客访问记录，含设备令牌），供部署者查看「登入记录」。**未执行时登入记录会一直为空。**
4. [migrations/0005_custom_pages.sql](migrations/0005_custom_pages.sql)：创建 `custom_pages`（自定义页面）与 `page_items`（页面内填报数据）。
5. [migrations/0006_managers.sql](migrations/0006_managers.sql)：创建 `managers` 与 `manager_sessions` 两张表。
6. [migrations/0007_page_password_and_ban.sql](migrations/0007_page_password_and_ban.sql)：为 `custom_pages` 增加页面访问密码字段，并为 `managers` 增加相关字段（依赖 `0005`、`0006`）。
7. [migrations/0008_page_ranks.sql](migrations/0008_page_ranks.sql) / [0009_page_th_options.sql](migrations/0009_page_th_options.sql) / [0010_page_clans.sql](migrations/0010_page_clans.sql)：让每个自定义页面拥有独立的段位 / 本数 / 部落。
8. [migrations/0011_page_custom_font.sql](migrations/0011_page_custom_font.sql)：为 `custom_pages` 增加本页字体字段（`font_family` / `font_scale`），供创建页面后自定义本页字体。
9. [migrations/0012_page_texts.sql](migrations/0012_page_texts.sql)：为 `custom_pages` 增加本页文案字段（`texts`），供按页自定义术语 / 文字（如把「部落」改成「游戏记录」），未覆盖的键回落全站与默认文案。
10. [migrations/0013_page_timezone_modules.sql](migrations/0013_page_timezone_modules.sql)：为 `custom_pages` 增加本页时区字段（`timezone`，留空跟随站点）与功能模块字段（`modules`，支持 `{"league":true,"war":true}`，默认关闭）。
11. [migrations/0014_report.sql](migrations/0014_report.sql)：创建设备上报相关表（`report_devices` / `report_games` / `report_events`），把多台设备的游戏库汇总到本站。
12. [migrations/0015_report_library.sql](migrations/0015_report_library.sql)：为设备增加归属页面字段（`page_id`），并为游戏增加人工标注列（状态 / 备注 / 评价 / 评分）。
13. [migrations/0016_report_game_hidden.sql](migrations/0016_report_game_hidden.sql)：为游戏增加软删除标记（`hidden`），用于移除扫描错误 / 不是游戏的条目。
14. [migrations/0017_report_game_cover.sql](migrations/0017_report_game_cover.sql)：为游戏增加「网页手动挑的封面」字段（`cover_override`），优先级高于手机上报的封面。
15. [migrations/0018_report_game_tags.sql](migrations/0018_report_game_tags.sql)：把游戏的单值状态升级为多标签（`tags`，一条游戏可同时打多个标签）。
16. [migrations/0019_report_game_cover_auto.sql](migrations/0019_report_game_cover_auto.sql)：为游戏增加「网站自动补的封面」字段（`cover_auto`），优先级最低、只填空位。
17. [migrations/0020_page_worklayout.sql](migrations/0020_page_worklayout.sql)：为 `custom_pages` 增加本页「工作布局」字段（`worklayout`），把工作记录页的模块 / 自定义提醒分散到自建子页面。
18. [migrations/0021_page_blocks.sql](migrations/0021_page_blocks.sql)：为 `custom_pages` 增加通用自定义模块字段（`blocks`），供每个页面自由拼装「自定义模块」（见上文）。
19. [migrations/0022_worklog_data.sql](migrations/0022_worklog_data.sql)：创建 `worklog_data`（工作记录页的财务 / 健康附带数据：手动开销、每月固定开销、储蓄目标、存款债务、大件目标、身体档案、睡眠、月度目标），按「页面 + 数据类型」各存一行、写入即 upsert，跨设备共用同一份，杜绝以前只存浏览器本机导致的丢失（见下文「工作记录」）。
20. [migrations/0023_logs_payload.sql](migrations/0023_logs_payload.sql)：为审计日志 `logs` 增加 `payload` 列（每条操作的完整数据 JSON 快照），日后可据此核对 / 找回数据；每条日志只在真的发生改动时写入。

> 从本版本起 Worker 会在首次请求时**自动补建缺失的表与列**（仅结构、不含种子数据），因此 `0004`~`0023` 即使漏跑也不会导致相应功能失效；但 `0001` 的种子数据（7 个部落 + 旧报名）仍必须手动执行。

可在 D1 控制台 **Console** 粘贴 SQL 执行，或在首次部署时运行：

```sh
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0001_init.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0002_storage_and_limits.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0003_redact_admin_session_logs.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0004_login_records.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0005_custom_pages.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0006_managers.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0007_page_password_and_ban.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0008_page_ranks.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0009_page_th_options.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0010_page_clans.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0011_page_custom_font.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0012_page_texts.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0013_page_timezone_modules.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0014_report.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0015_report_library.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0016_report_game_hidden.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0017_report_game_cover.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0018_report_game_tags.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0019_report_game_cover_auto.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0020_page_worklayout.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0021_page_blocks.sql
npx wrangler d1 execute coc-cwl-signup --remote --file=migrations/0022_worklog_data.sql
```

每项迁移都只需对目标远程数据库执行一次；执行前建议先备份 D1。升级现有数据库时不要重跑 `0001`。**漏跑 `0002` 不会再导致限流 / 令牌校验降级**：Worker 每个请求都会先执行 `ensureSchema()`，自动补建 `device_tokens`、`rate_limits` 等表（**成功后才标记为已完成，失败会在下次请求自动重试**）。仍建议执行 `0002`，以便回填老版本已签发、尚未登记的设备令牌。

定时清理依赖 `wrangler.jsonc` 中的 Cron Triggers（默认每 6 小时一次），`npx wrangler deploy` 会自动生效。
容量额度默认取服务器（Cloudflare D1）给你的 500 MB，可在部署者面板「存储容量」里改成你实际拿到的额度，
或用 Secret / 变量 `STORAGE_LIMIT_BYTES` 覆盖（单位：字节）。


本地预览可执行 `npm run preview`。未配置本地 D1 时只能确认静态页面；API smoke 需先在 Wrangler 本地配置 D1 绑定。`npm run build` 会编译 Tailwind 并把 Font Awesome CSS/字体复制到 `dist`，部署不再依赖外部样式 CDN。

Docker 首次部署必须在 `.env` 或环境中提供强 `ADMIN_PASSWORD`，不再提供默认密码。Cloudflare 自定义域名需在你的 Cloudflare 账号中绑定并配置 DNS；代码仓库无法替代账号权限完成此步骤。

## 主题与特效

- **配色**：界面配色基于 [daisyUI](https://daisyui.com/) 的调色变量（MIT，变量文件 [styles/daisyui-themes.css](styles/daisyui-themes.css)），
  纯 CSS 变量、无 JS 无动画，开销极低；配色跟随系统浅/深色（`html[data-theme]`），不再在页面里提供换肤入口。
- **特效**：默认「流畅」模式，关闭毛玻璃 `backdrop-filter`、上升气泡、胶片颗粒等重动效，明显降低卡顿；
  需要更多海边动效时，在顶部气泡面板的「功能菜单」里把「特效：流畅」切成「全开」（照片缓慢推移、上升气泡、胶片颗粒；选择记在本地 `localStorage`）。
  角色气泡在两种档位下都会一直飘着（只用 `transform`，GPU 合成，开销很低）。
- **海景背景**：使用**真实自由版权海景照片**，按「当前月份判季节（春/夏/秋/冬）+ 当前钟点判时段（晨/昼/昏/夜）」自动切换，
  照片以海/浪/天空等自然元素为主，之上叠一层跟随当前配色的柔光。图片本地托管、随构建拷进 `dist/scenes/`，
  仍不依赖第三方 CDN；素材来源与授权见 [styles/scenes/CREDITS.md](styles/scenes/CREDITS.md)。
- 构建时 daisyUI 配色变量与 Tailwind、Font Awesome 一起内联进 HTML，仍不依赖第三方 CDN。

## 破坏性操作与二次确认（防误删）

站内**所有会删除 / 清空数据的操作**，都会先弹出**10 秒读秒确认弹窗**：倒计时结束前「确认」按钮保持禁用，避免手滑误删。目前纳入此保护的操作：

| 操作 | 影响范围 | 接口 |
|---|---|---|
| 删除整个页面 | 该页面 + 本页全部填报数据，不可恢复 | `DELETE /api/pages/:id` |
| 清空名单 / 清空本页报名 | 本页（或主界面）全部正选 / 替补报名；清空前自动归档当期数据 | `POST /api/reset` |
| 删除部落 | 该部落 + 其下全部报名记录，不可恢复 | `DELETE /api/clans/:id` |
| 移除 / 退赛某条报名 | 删除该条报名记录 | `DELETE /api/entries/:id` |
| 手动「检查并清理」存储 | 容量超阈值时从最旧记录开始清理（3 个月内记录保留） | `POST /api/admin/storage/prune` |

> 读秒时长由 `index.html` 中的常量 `DESTRUCTIVE_CONFIRM_SECONDS`（默认 10 秒）控制，并可通过 `options.seconds` 单独覆盖——其中**移除 / 退赛单条报名**为 **3 秒**（影响面小），其余删除 / 清空仍为 10 秒；除个别可解除的操作外，其余均为不可逆删除，请谨慎确认。容量超限时的**自动清理**由定时任务在后台触发，不经过该弹窗，但面板会回报「删了多少条、最早删到何时」。

## 重要

- GitHub 仓库页和 GitHub Pages 不是可用的访问链接；必须使用 Cloudflare Worker 部署后生成的 `workers.dev` 地址。
- Cloudflare 账号需要授权 GitHub 仓库，并由你创建 D1 数据库、设置部署者密码；这些账号凭证不能由代码代替。
- 不要把部署者密码写入仓库或公开发给群友。

## 安全须知（公开仓库务必阅读）

本项目代码与说明是公开的，任何已提交到 Git 历史的内容都可被下载。为防止攻击，请遵守：

1. **绝不提交数据库文件、`.env` 或任何密钥。** `.gitignore` 和 `.dockerignore` 会排除常见环境变量文件、SQLite 数据库和备份；若历史中曾提交 `data/app.db`（可能含部署者密码哈希与会话令牌），必须：
   - 在部署者面板或 Cloudflare 控制台**更换部署者密码**（旧哈希已泄露，弱密码可被离线破解）；
   - 让所有旧会话失效：直接在数据库执行 `DELETE FROM sessions`；
   - 重写所有分支历史，并联系 GitHub Support 清除关闭 PR 的缓存视图和引用。仅重写分支**不能**清除 GitHub 的 PR 引用。
   - （本仓库实际残留情况见下方「安全审计结论」：残留库仅含内置默认口令 `0921` 的哈希与过期会话，**未**包含真实部署者密码。）
2. **部署者密码请用 12 位以上、随机、不重复的强密码。** 免费版 Workers 单请求 CPU 预算有限，PBKDF2 迭代被限制为 10000 次；
   对付费版可在 Cloudflare 设置变量 `PASSWORD_HASH_ITERATIONS` 调高（最高 1000000）。
3. **不要设置 `ADMIN_PASSWORD` 之外还保留默认口令。** 代码不内置默认密码；首次初始化需要一次性 `ADMIN_SETUP_TOKEN`，用后即焚。
4. **接口现状**：部署者接口用 Bearer 会话令牌鉴权（非 Cookie，天然免疫 CSRF）；写操作有 IP 级限速；
   设备令牌由服务端签发登记，伪造令牌无法认领/篡改报名；所有 SQL 均使用参数绑定（无注入）。
   相关表由 `ensureSchema()` 自动补建（漏跑 `0002` 也不会降级；仅在数据库本身不可用时才 fail-open——宁可放行也不误伤正常用户），仍建议按上文执行 `0002` 回填历史令牌。

## 安全审计结论（2026-11，2027-01 复核）

已静态审查当前 Worker / Node 后端、前端页面和部署配置；线上部署状态另需在 Cloudflare 控制台核实：

- **代码审查未确认常见可直接利用漏洞**：SQL 使用参数绑定；部署者接口用 Bearer 会话令牌（非 Cookie）；
  报名修改 / 退赛校验设备令牌归属（无跨页）；前端所有动态内容经 `escapeHtml` 转义（无存储型 XSS）；错误响应不回传内部细节（无信息泄露）。
- **分支历史已重写，但 PR 引用仍残留（2027-01 已实测核实）**：当前远端分支已移除数据库文件、旧默认口令和 `.trae-html-share-packages/`；但 GitHub 仍可通过关闭 PR 的 `refs/pull/*/head` 访问旧提交——实测 `refs/pull/10/head` 即可取到 `data/app.db` 与源码压缩包。所幸该 `data/app.db` 是早期 Node 版的小型演示库：其中 `settings.adminPwd` 核对后**只是内置默认口令 `0921`** 的 scrypt 哈希，`sessions` 也早已过期；它**不包含**当前 Worker 版的管理员密码哈希（存于 D1 `settings.adminPasswordHash`，PBKDF2）或任何线上数据。要彻底清除需由 GitHub Support 处理 `refs/pull/*`（仅重写分支不能清除 PR 引用）。
- **本轮加固**：全站响应新增 `Strict-Transport-Security`（HSTS）；Docker 改为以非 root 的 `node` 用户运行，`/data` 归属该用户；
  Compose 增加 `no-new-privileges:true`。

仍需处理或核实的事项：

1. 页面 CSP 必须保留 `script-src 'unsafe-inline'`（页面大量使用内联 `onclick` 与内联 `<script>`），这是该事件模型下的**固有取舍**——**删掉这些内联事件、改用外置脚本才能收紧 CSP，改动面极大**。因此 XSS 以防线的第二道为主：前端所有动态内容一律经 `escapeHtml` / `escapeAttr` 转义（见上文审计结论）；CSP 已把 `default-src` 收紧为 `'self'`，并设 `object-src 'none'`、`base-uri 'self'`、`frame-ancestors 'none'`、`form-action 'self'`。CSP 已放行 Cloudflare 自动注入的 Web Analytics beacon（`static.cloudflareinsights.com` / `cloudflareinsights.com`）；若你不使用该统计，可在 Cloudflare 后台关闭 Web Analytics 而不是收紧 CSP。
2. 免费版 Workers CPU 预算有限，PBKDF2 迭代仅 10000 次，务必使用强密码。
3. 限流为 IP 级；相关表由 `ensureSchema()` 自动补建，漏跑 `0002` 不再降级（仅在数据库本身不可用时 fail-open）。
4. `wrangler.jsonc` 中的 `database_id` 随仓库公开（仅 ID，凭它无法访问数据）。
5. 生产必须启用 HTTPS（`workers.dev` 自带；自建 Docker 请前置反向代理配置 TLS），否则密码与令牌会明文传输。
6. 公开报名接口会返回昵称、大本营等级和部落信息；只录入允许公开展示的数据。
7. 部署者密码轮换后应主动清空 `sessions`，使旧 Bearer 会话失效。
