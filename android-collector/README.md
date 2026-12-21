# 游戏库采集 App（android-collector）

把多台手机 / 平板上「下载过 / 已安装 / 已卸载」的游戏汇总到你的站点。是三步方案里的第 2 步，
上报接口用的是站点已有的 `POST /api/report/sync`（见 `functions/api/[[path]].js`）。

> 三步方案的完整进度、接口契约与后续接手方式见 [HANDOVER.md](file:///workspace/android-collector/HANDOVER.md)。

## 采集哪三类

用户要求的全部来源都在这里，一次扫描一并上报：

| 类型 | 扫描器 | key 形如 | 说明 |
| --- | --- | --- | --- |
| 下载的游戏资源压缩包 | `ArchiveScanner` | `archive:<文件名>` | 扫描你配置的下载目录，识别 `.zip/.rar/.7z/.tar.gz` 等压缩包，记录**压缩包文件名** |
| 解压出来供模拟器读取的游戏 | `EmulatorScanner` | `emulator:<目录绝对路径>` | 扫描你配置的解压根目录，一级子目录里若含 `*.xp3 / *.rpa / *.ks / *.pck / *.ypf / *.exe` 等特征文件即视为一个游戏，记录**游戏名 + 目录 + 引擎** |
| 独立 App 游戏 | `AppScanner` | `app:<包名>` | 用 `PackageManager` 列出已安装应用，默认只保留游戏类（游戏分类 / 已知模拟器包名 / 命中关键词） |

「已安装 / 已卸载」的判断：App 每次上报**整库快照**，服务端与上一次对比——
新出现记 `installed`（新下载 / 首次出现），消失记 `uninstalled`（已卸载 / 移除）；
本地也会用 `last_snapshot.json` 记录上一次结果，在界面上显示「本机新增 X / 消失 Y」。

封面 / 图标：`CoverResolver` 按游戏名先查 **VNDB**（`api.vndb.org/kana/vn`），再查 **Bangumi**
（`api.bgm.tv/search/subject`）拿到封面 URL 一并上报（结果本地缓存，避免重复联网）。
注意：站点上报接口存的是封面的 **URL 字符串**，不接收图片文件本身。

## 目录结构

```
android-collector/
├── settings.gradle.kts / build.gradle.kts / gradle.properties
├── gradle/wrapper/gradle-wrapper.properties
└── app/
    ├── build.gradle.kts                 # applicationId com.galreport.collector，minSdk 26 / targetSdk 34
    └── src/main/
        ├── AndroidManifest.xml
        ├── java/com/galreport/collector/
        │   ├── MainActivity.kt           # 设置界面：地址 / 令牌 / 目录 / 开关 / 立即上报
        │   ├── Prefs.kt                  # 本地设置 + 封面缓存
        │   ├── Model.kt                  # GameEntry（与 /api/report/sync 的 games[] 对齐）
        │   ├── Scanners.kt               # 三类扫描器
        │   ├── GameCollector.kt          # 汇总 + 补封面
        │   ├── CoverResolver.kt          # VNDB / Bangumi 查封面
        │   ├── SyncRunner.kt             # 采集→差分→上报（定时与手动共用）
        │   ├── Reporter.kt               # POST /api/report/sync
        │   ├── SnapshotStore.kt          # 本地保存上次结果
        │   ├── SyncWorker.kt             # WorkManager 后台任务
        │   ├── SyncScheduler.kt          # 每天定时调度（本机每天一次，跑完即退）
        │   └── Http.kt / Model.kt
        └── res/…
```

## 使用步骤

1. 在站点（用站点所有者账号）先建一台「上报设备」，拿到 `#R-` 开头的令牌。
   接口：`POST /api/admin/report-devices`，body `{"name":"我的手机"}`。
2. 用 Android Studio 打开 `android-collector/` 目录并同步 Gradle（首次会下载 Gradle 8.7 与依赖）。
3. 运行 / 打包：`./gradlew assembleRelease`（正式签名，产物 `app/build/outputs/apk/release/app-release.apk`）。
   **发新版本务必用仓库里的固定密钥 `release.keystore`**，否则老用户无法覆盖升级——完整流程见 [HANDOVER.md](file:///workspace/android-collector/HANDOVER.md) 的「采集 App · 打包 / 签名 / 发布」。
4. 装到设备后打开 App，填写：
   - **服务器地址**：你的站点根地址，如 `https://你的站点.workers.dev`
   - **上报令牌**：第 1 步拿到的 `#R-...`
   - **解压目录 / 下载目录**：每行一个绝对路径（如 `/storage/emulated/0/Galgame`）
   - 选择要采集的类型，设置「每天自动扫描时间」（HH:mm，本机每天自动启动一次）
   - （可选）点 **「选择游戏文件夹」** 像文件管理器一样进入目录、勾选**「装着游戏文件夹的那一层」**：
     它下面的每个子文件夹会被当作一个游戏（子文件夹名即游戏名），游戏文件夹内部的文件夹不会再被算成游戏；
     有些游戏嵌在更深的多层文件夹里时，把相应那几层所在的文件夹也一并勾上
   - （可选）填 **「排除关键词」**：条目名（文件夹名 / 压缩包名 / App 名）命中任意一个就不录入，如 `备份, 存档, 汉化补丁`
   - （可选）点 **「选择要记录的 App」** 勾选你想记录的 App：勾了谁就只录入谁；
     一个都不勾则按默认规则（游戏分类 / 常见模拟器包名 / 关键词匹配应用名）自动识别
5. 点 **申请「所有文件访问」权限**（Android 11+ 扫描任意目录必须），然后 **立即扫描并上报**。

**四类来源都支持**：① 下载的**压缩包**（下载目录）② **解压**出来的游戏文件夹（游戏文件夹）③ **安装的独立 App** 游戏（App 选择器）。
每类都能在主界面用勾选框单独开关，且都能用「关键词 / 排除 / 勾选」自定义；扫描结果里会标注各自来源（archive / emulator / app）。

## 换新包 / 换手机：配置与网站记录都不会丢

设备身份由 **`#R-` 令牌**决定（服务器按「设备 + 游戏 key」存游戏库与人工标注）。因此只要**填回同一个令牌**，网站上已有的游戏库、状态 / 评分 / 备注 / 封面 / 标签等标注都会**全部继承回来**，换包或换手机都不受影响。

- 主界面 **「备份配置」**：把全部设置（服务器地址、`#R-` 令牌、目录、开关等）导出成一段**可复制的备份码**（会同时复制到剪贴板并弹窗展示）。
- 主界面 **「从备份恢复配置」**：在新装 / 新手机上粘贴这段备份码，一键恢复全部设置。
- 令牌也能在网站「设备上报管理」里随时查看 / 复制，手填回去同样有效。

> **关于签名密钥**：App 的签名密钥（keystore）与口令**不放在代码仓库里**，而是加密托管在网站的「**签名密钥保险箱**」（登录站点 →「全局管理」，仅站点所有者 / 最高管理员可见，可取回或下载）。换电脑 / 重装环境时从这里取回即可，保证 App 能一直**覆盖升级**。
> v1.3 起更换了新的私有密钥，因此**装过 v1.1 / v1.2 的手机需要「先卸载、再装新包」**（卸载会清掉上面的本地配置）；换包前先在旧版点「备份配置」存下备份码，装好后「从备份恢复配置」粘贴还原即可。服务器上的游戏库与标注不受影响。

## 任务记录 / 诊断（看每天跑得怎么样）

主界面点 **「任务记录 / 诊断」** 进入：可自定义**每天自动扫描时间（HH:mm）**，并查看：

- **计划与上次运行**：本机每天几点自动跑、上次实际是几点跑的、成功还是失败；
- **诊断与解决办法**：自动检测并给出可执行建议——未配置地址 / 令牌、缺「所有文件访问」权限、
  未加入电池优化白名单、超过 26 小时没成功运行（疑似被系统清理）、最近几次的失败原因等；
- **运行记录**：最近 20 次逐条列出（时间 / 成功或失败 / 原因分类：未配置、权限不足、网络问题、服务器错误、未知错误），失败项附带解决建议；
- 页面内提供 **「加入电池优化白名单」** 与 **「申请所有文件访问权限」** 两个一键按钮，从系统设置返回后会自动刷新状态。
- 国产 ROM 还需在系统设置里允许本应用的**自启动 / 后台运行**，否则每日任务可能不触发。

## 权限说明

- `MANAGE_EXTERNAL_STORAGE`：Android 11+ 读取非标准媒体目录下的 galgame 解压目录 / 压缩包。
- `READ_EXTERNAL_STORAGE`：Android 12 及以下的等价权限。
- `QUERY_ALL_PACKAGES`：Android 11+ 才能列出全部已安装 App，用于识别独立 App 游戏。
- `INTERNET`：上报与查封面。
- `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`：把本应用加入电池优化白名单，保证「每天一次」的任务不被系统跳过。

## 已知限制

- 定时任务由 Android WorkManager 驱动，**每天只跑一次**（在设定的 HH:mm 前后触发），跑完即结束、不常驻后台；
  手动点「立即扫描并上报」时，采集 + 上传、网站接收录入完成后会**自动关闭 App 进程**省电。每台设备各装一份、各自每天跑一次。
- 封面只上报 URL；若某游戏在 VNDB / Bangumi 查不到，`coverUrl` 留空。
- 本工程是源码，需在你的 Android Studio（含 Android SDK）里编译出包；仓库不会随站点一起部署
  （站点只用 `dist/` 目录）。
