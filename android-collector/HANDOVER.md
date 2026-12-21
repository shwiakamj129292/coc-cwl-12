# 游戏库汇总方案 · 交接说明（HANDOVER）

> 目标：把多台手机 / 平板的游戏库（游戏名、封面、是否已下载 / 已卸载、游玩时长）汇总到本站。
> 本文件记录**已完成的**与**未完成的**部分，方便后续接手快速继续，不必重新调研。

## 总览

| 步骤 | 内容 | 状态 | 位置 |
| --- | --- | --- | --- |
| 1 | 网站上报 API（接收多设备游戏库） | ✅ 已完成并合并 main | PR #116（merge `7c29471`） |
| 2 | Android 采集 App（三类来源采集并上报） | ✅ 已完成并合并 main | PR #117（merge `e63424d`），`android-collector/` |
| 3 | Fork Tyranor-Next：读它的库 + 时长直接上报 | ⛔ 未完成（受工具权限阻塞，见下） | 计划见下方「第 3 步」 |

---

## 第 1 步 · 网站上报 API（已完成）

- 迁移：[migrations/0014_report.sql](file:///workspace/migrations/0014_report.sql) —— 三张表：
  - `report_devices`（每台设备一行：`name` / `token`（`#R-` 开头）/ `enabled` / 时间戳）
  - `report_games`（按「设备 + `game_key`」唯一：`title` / `engine` / `source` / `installed` / `cover_url` / `playtime_ms` / `last_played_at` / `first_seen_at` / `last_seen_at`）
  - `report_events`（追加的 `installed` / `uninstalled` 事件历史）
- 接口在 [functions/api/[[path]].js](file:///workspace/functions/api/[[path]].js)：

  | 方法 & 路径 | 鉴权 | 说明 |
  | --- | --- | --- |
  | `POST /api/report/sync` | 请求头 `x-report-token`（`#R-`，不要求登录） | 一次上报**整库快照**，服务端与上次对比 |
  | `GET /api/report/games` | 站点所有者 / wildcard 最高管理员 | 查询参数 `device` / `installed=1` / `q=` |
  | `GET /api/report/events` | 同上 | 查询参数 `limit`（≤500） |
  | `GET /api/admin/report-devices` | 同上 | 设备列表（含 `gameCount` / `installedCount`） |
  | `POST /api/admin/report-devices` | 同上 | 建设备，body `{"name":"我的手机"}`，返回含 `token` |
  | `PUT /api/admin/report-devices/:id` | 同上 | `{name}` / `{enabled}` / `{regenerateToken:true}` |
  | `DELETE /api/admin/report-devices/:id` | 同上 | 删除设备及其游戏 / 事件 |

- `POST /api/report/sync` 请求体契约：
  ```json
  {
    "full": true,
    "deviceName": "我的手机",
    "games": [
      { "key": "稳定唯一标识", "title": "游戏名", "engine": "kirikiri",
        "source": "emulator", "installed": true, "coverUrl": "https://...",
        "playtimeMs": 0, "lastPlayedAt": 0 }
    ]
  }
  ```
  返回：`{ ok, device:{id,name}, received, added, removed, updated, events }`。
  差分规则：新出现的 key 记 `installed`（**新下载/首次出现**）；`full` 快照里消失的旧记录记 `uninstalled`（**已卸载/移除**）；`installed` 由 0→1 记「重新出现」。
- 关键实现点：`reportToken()`（正则 `^#R-[A-Z0-9]{8,64}$`）、`reportSync()`、`reportListGames()`、`reportDeviceCreate/Update/Delete()`；限速 `report-sync` 120 次/分钟；上报体上限 `MAX_REPORT_BODY = 1 MiB`、单次最多 `MAX_REPORT_GAMES = 5000` 个。
- 测试：`tests/pages-api.test.cjs` 中「设备上报：令牌创建、整库同步、安装/卸载事件与权限控制」（`npm test`，共 42 条全过）。

## 第 2 步 · Android 采集 App（已完成）

见 [android-collector/README.md](file:///workspace/android-collector/README.md)。三类采集：

1. `ArchiveScanner` —— 下载目录里的**资源压缩包文件名**（`.zip/.rar/.7z/.tar.gz`…）
2. `EmulatorScanner` —— 解压出来供模拟器读取的**游戏目录 / 文件名**（按 `*.xp3 / *.rpa / *.ks / *.pck / *.ypf / *.exe` 识别，`engine` 分类，key = 目录绝对路径）
3. `AppScanner` —— **独立 App 游戏**（`PackageManager`）

外加：本地快照差分（`last_snapshot.json`，新下载 / 已卸载）、WorkManager 定时扫描（≥15 分钟）、`CoverResolver` 按游戏名查 VNDB / Bangumi 封面 URL、每设备 `#R-` 令牌上报。
构建与发布流程见下方「采集 App · 打包 / 签名 / 发布」。仓库不参与站点部署（站点只用 `dist/`）。

## 第 3 步 · Fork Tyranor-Next 直接读库上报（未完成）

**为什么值得做**：如果游戏主要在 Tyranor 里玩，Tyranor 本身就存了游戏名 / 封面 / 时长，fork 后直接读它的数据库上报最省事，多设备各自上报还能合并。

**已完成的调研（直接可用，无需重查）** —— 参考仓库 `/tmp/Tyranor-Next`（SIRENA-Core/Tyranor-Next，Kotlin + Compose，约 426MB）：

- 数据来源（`app/src/main/java/com/tyranor/next/core/settings/AppStorageNames.kt`）：
  - 游戏库：Room 库 `game_library.db`，表 `games`（实体 `core/game/storage/GameEntity.kt`），列含 `uri`(PK) / `title` / `engine` / `cover_uri` / `cover_source` / `vndb_id` / `bangumi_id` / `hikarinagi_id` / `nextmoe_id` / `last_opened_at` 等。
  - 游玩时长：`game_playtime.db`（`core/game/playtime/`）。
- 现成读取入口：
  - 全量游戏：`GameLibraryRepository.loadGames(context): List<ScanGame>`（suspend，内部走 `GameLibraryDao.getAllGames()`）；`ScanGame` 字段：`title / uri / engine(EngineType) / coverUri / coverSource / vndbId / bangumiId / openTime`。
  - 时长：`GamePlaytimeRepository.observe(context, uri): Flow<GamePlaytimeStats>`，取 `totalMillis`；底层 `PlaytimeRecordLogic.statsFor(uri, records)` / `merge()`。
- 基础设施（都已具备，不用引新依赖）：
  - 设置存储是**纯 SharedPreferences**（文件 `app_settings`，见 `core/settings/AppSettingsStore.kt` 的读写范式）。
  - **WorkManager 已在用**（`androidx.work:work-runtime-ktx:2.11.2`，参考 `core/updater/BackgroundUpdateWorker.kt` 的 `enqueue()` 周期/一次性任务写法）；**OkHttp 5.5.0 已是依赖**。
  - 页面系统是自定义 `AppPage` sealed interface + `PageStack.SameWindowPages`（`ui/common/page/AppPage.kt` / `PageStack.kt`），不是 Navigation Compose。设置页 `ui/settings/SettingsScreen.kt` 用 `openPage(AppPage.AppSettings)` 跳转；行组件：`ui/common/ArrowPreference.kt`、`SwitchPreference`（`MotionSwitch.kt`）、`SettingsEntryCard.kt`。
  - 构建：`compileSdk 37 / minSdk 26 / targetSdk 36`，Kotlin 2.3.20，Compose BOM 2026.05.01，Room 2.7.2。

**计划实现（尚未编写代码）**：新增自包含包 `com.tyranor.next.core.galexport`：
- `GalExportPrefs`：存「服务器地址 + `#R-` 令牌 + 开关 + 上次结果」到 `app_settings`。
- `GalExportRepository.collect(context)`：`loadGames` + 逐游戏时长 → 组装 `games[]`（建议 `key = uri`、`engine = engine.name`、`source = "tyranor"`、`coverUrl = coverUri`、`playtimeMs = totalMillis`、`lastPlayedAt = openTime`）。
- `GalExportClient`：OkHttp `POST {baseUrl}/api/report/sync`，请求头 `x-report-token`，body 同第 1 步契约。
- `GalExportWorker`（CoroutineWorker）+ 周期调度（仿 `BackgroundUpdateWorker`）。
- UI：新增 `AppPage.GalExport` 页 + `GalExportScreen`（两个文本框 + 开关 + 「立即上传」按钮），在 `SettingsScreen` 加一个 `ArrowPreference` 入口。

**阻塞原因**：当前环境 `gh` 登录的是 **GitHub App 集成令牌**，`gh repo fork SIRENA-Core/Tyranor-Next` 返回 `HTTP 403: Resource not accessible by integration`，即**无法用当前令牌创建 fork**（但可以写已有仓库，PR #116/#117 就是这样推的）。

**接手方式（二选一）**：
1. 在 GitHub 网页点 Fork，把 `SIRENA-Core/Tyranor-Next` fork 到自己账号；之后用有权限的账号（或让当前 App 能写的仓库）把实现推上去。
2. 让有 fork 权限的账号执行 `gh repo fork SIRENA-Core/Tyranor-Next --clone`，再按上面「计划实现」提交。

---

## 采集 App · 打包 / 签名 / 发布（每次发新版本都照这个来）

发一版新 APK 只需按顺序做这几步，重点是**永远用同一把固定的签名密钥**（密钥文件本身**不入库**）：

1. **改版本号**：`android-collector/app/build.gradle.kts` 里 `versionCode` 加 1、`versionName` 改成新版本号。
   （网站会自动读取 `versionName` 与 `CHANGELOG.md` 显示在下载处，改这里网站就跟着更新。）
2. **写更新日志**：在 `android-collector/CHANGELOG.md` **最上面**新增一节（`## vX.Y（日期）` + 若干 `- 条目`）。
3. **签名密钥（已移出仓库）**：密钥文件 `android-collector/release.keystore` 与口令 `android-collector/keystore.properties` 都在 `.gitignore` 里，**不进版本库**。
   - 构建时 `app/build.gradle.kts` 依次读取：本地 `keystore.properties` → 环境变量 `GAL_KEYSTORE_STORE_PASSWORD` / `GAL_KEYSTORE_KEY_ALIAS` / `GAL_KEYSTORE_KEY_PASSWORD`；都没有时退化为「无签名构建」（绝不把密钥写死进仓库）。
   - **必须始终用同一把密钥签名**，装着旧版的用户才能**覆盖安装**升级。换密钥会让所有用户被迫「先卸载再安装」（卸载会清掉手机里的本地配置：服务器地址 / #R- 令牌 / 目录与勾选）。
   - **取回 / 备份密钥**：登录站点（站点所有者或最高管理员）→「全局管理」→ **「签名密钥保险箱」**，可查看 / 复制口令、下载 `.keystore`、替换或清除（密钥与口令以 AES-GCM 加密存放于服务器 `settings` 表）。换电脑或重装环境时在这里取回即可，不必把密钥留在公开仓库。
4. **出包**：`cd android-collector && ./gradlew assembleRelease`，产物 `app/build/outputs/apk/release/app-release.apk`。
5. **发布**：把产物**覆盖**到站点下载位 `public/gal-collector.apk`（`npm run build` 会把它拷进 `dist/`）。
6. **提交**：走下方「接手须知」里的分支 + PR 流程合并进 `main`，Cloudflare 会自动部署、下载处即更新。

### 沙箱内构建（没有 Android Studio 时也能出包）

沙箱里可以自带 Android SDK 编译，用系统 `gradle`（wrapper 8.7 在沙箱会下载超时，不用它）：

```bash
export JAVA_HOME=~/.local/share/mise/installs/java/17.0.21.1+2   # Android 需 JDK17
export ANDROID_SDK_ROOT=/opt/android-sdk ANDROID_HOME=/opt/android-sdk
export GRADLE_OPTS="-Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=18080 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=18080"
export HTTP_PROXY=http://127.0.0.1:18080 HTTPS_PROXY=http://127.0.0.1:18080
cd android-collector && gradle :app:assembleRelease --no-daemon --console=plain
```

SDK 组件（`cmdline-tools` + `platform-tools` + `platforms;android-34` + `build-tools;34.0.0`）用 `sdkmanager` 装到 `/opt/android-sdk`；`android-collector/local.properties` 写 `sdk.dir=/opt/android-sdk`（该文件已在 `.gitignore`，不入库）。

---

## 接手须知 · 环境与提交流程（重要）

本仓库无 git 身份配置，按下面做才能直接提交：

- **提交**：`git config user.*` 为空，提交时必须带环境变量，否则 commit 失败：
  ```bash
  GIT_AUTHOR_NAME=shwiakamj129292 GIT_AUTHOR_EMAIL=arnold20030921@gmail.com \
  GIT_COMMITTER_NAME=shwiakamj129292 GIT_COMMITTER_EMAIL=arnold20030921@gmail.com \
  git commit -m "..."
  ```
- **提 PR / 合并**（`gh` 登录的是 GitHub App 集成令牌：**能推分支、开 PR、合并，但不能 fork**）：
  ```bash
  git push -u origin <分支>
  gh pr create --head <分支> --base main --title "..." --body "..."   # 必须带 --head
  gh pr merge <PR号> --merge --delete-branch
  git checkout main && git pull --ff-only
  ```
- **部署**：合并进 `main` 会触发 Cloudflare 自动部署；站点只用 `dist/`，`android-collector/` 不参与部署。
- **出 APK**：沙箱已自带 Android SDK（`/opt/android-sdk`）与 JDK17，可直接编译出包，命令见上方「沙箱内构建」；也可用 Android Studio 打开工程 `./gradlew assembleRelease`。**务必用同一把固定密钥**（本地 `keystore.properties` + `release.keystore`，或 CI 环境变量；见「采集 App · 打包 / 签名 / 发布」）。
- **测试**：`npm test` 应 48 条全过（含设备上报与签名密钥保险箱用例）。`npm run build` 在沙箱会因缺 `node_modules`（`@fortawesome/...`）报 ENOENT，属既有现象，与本次改动无关。

## 快速验证 / 接手入口

- 跑测试：`npm test`（应 48 条全过，其中包含设备上报与签名密钥保险箱用例）。
- 上报链路自测：用站点所有者账号 `POST /api/admin/report-devices` 拿 `#R-` 令牌 → 用采集 App 或直接 `curl` 往 `POST /api/report/sync` 发一条 `full` 快照 → 再 `GET /api/report/games` / `GET /api/report/events` 应能看到记录与 `installed` 事件。
- 前端展示（**已做**）：站点「我的页面」里内嵌了游戏库（调用 `GET /api/report/games`），每条游戏可**点开直接操作**（打标签 / 换封面 / 评分 / 备注 / 改名 / 移除），可按**设备 / 标签**快速筛选、并显示所属设备。
- 网页「打开」→ 唤起采集 App：网页游戏库里每条有「打开应用 / 打开安装包 / 打开压缩包 / 打开游戏目录」按钮，点它用隐藏 iframe 触发自定义 scheme `galcollector://open?key=…&title=…`；App 端由 [OpenTargetActivity.kt](file:///workspace/android-collector/app/src/main/java/com/galreport/collector/OpenTargetActivity.kt) 接收，按 key 前缀在本机执行跳转（启动应用 / 系统「打开方式」/ 文件管理器定位，失败则复制路径）。scheme 注册在 `AndroidManifest.xml`，共享文件经 `FileProvider`（`${applicationId}.fileprovider` + `res/xml/file_paths.xml`）。
