# W13 · 本地运行和发布

打开启动.html 或运行 python3 -m backend.app --open。仅回环服务。自检运行 python3 -B ops/preflight.py，含南京地形和双策略复算。完整检查使用 python3 -B ops/verify.py --require-node --ui，需要 Node 和 @napi-rs/canvas。浏览器回归单独执行 ops/browser.py，需要 Playwright 和 Chromium。[数据故障排查](../docs/REGION.md)。

每次封版后先用 GitHub CLI 登录本人账号，单独克隆公开仓库，在完整开发库运行 `python3 -B ops/sync_github.py <公开克隆目录> --through 13`。预演只在独立克隆内写 refs/preview，检查版本清单、私有文件排除及历史可达性。核实目标账户和预演结果，再用同一命令加 --publish 原子更新公开 main 与版本标签。后续版次改为对应编号。同一版本下按 rc.1、rc.2 等顺序保留每个候选版，缺号时停止。禁止向公开库直接推送开发历史或桌面整包。保持线上已有工作流。遇到远端新提交、标签冲突或身份异常时保留所有历史，先核对差异。

W03–W06 的公开快照从 W02 延伸。W07 采用已合并的线上版本，W08 及以后顺序衔接 W07。各版使用同一文件过滤规则和独立校验清单。旧同步命令只作历史记录，不再适用。

# W12 · 选区运维

[数据来源与故障处理](../docs/TERRAIN.md)。本机模式仍绑定回环地址。自检额外复算 144 人的汶川样例，请等待结果。外部数据服务不可用时使用内置样本或上次导出的城市，勿用平地代替缺失的地形。回退前另存草图，关闭当前服务，打开同级 SwarmMind-W11-备份 内的启动页。W11 不识别带 geo 字段的文件。下方历史步骤仅供对应版本参考。

# W11 · 本地交付

双击启动.html。服务模式可用 python3 -m backend.app --open。离线包先用 python3 -B ops/preflight.py 核对完整性与仿真结果。完整回归使用 python3 -B ops/verify.py --require-node --ui，需 Node 和可选的 @napi-rs/canvas。Windows 用 py -3 替换 python3。服务只监听回环地址。自动暂存与旧版分开。回退前先下载草图，保留新版目录，再将旁边的 SwarmMind-W10-备份 改回 SwarmMind。旧版不能导入带 streets 和 lots 的新地图。本地仓库和完整发布包含私人历史资料，不能直接公开。

# W10-C · 当前城市工作台

[使用与架构](../docs/城市建造.md) · [验收与可复现实验](../evidence/W10/验收.md)。默认页面先进入建造，开始仿真后沿用同一工作台。切换或导入新草图后重新运行。

本地命令为 python3 -m backend.app --open 和 python3 -m backend.app --mission examples/city.json。HTTP 后台可并发分发静态资源。自检 python3 ops/preflight.py，回归 python3 ops/verify.py --require-node --ui。Windows 可用 py -3。回退到 v0.9.0-rc.1 前保存本轮草图与实验，旧版不支持新城市。含文稿的本地工程不得直接推送公开库。

以下为此前阶段归档。

# 本机运维手册

## 当前版本 0.9.0-rc.1

1. [使用手册](../docs/使用手册.md) 列出离线启动、端口服务和复算命令。仅使用启动.html。默认服务只监听 127.0.0.1:8848，端口占用可加 --port 8850，停止按 Ctrl+C。调试入口 /api/v1/health。服务模式右上角“…”可执行后台复算。
2. 先用 python3 ops/preflight.py 校验发行包，再在独立开发副本运行 python3 ops/verify.py --require-node --ui。需要 Node 及 @napi-rs/canvas。python3 ops/browser.py 需要 Playwright 和 Chromium。检查 runs 新目录，区分模拟界面检查与真实浏览器测试。
3. 仅在干净发行标签下用 python3 ops/package_release.py 打包。完整私有目录与 ZIP 含论文和讲稿，禁止向公开库直接推送。当前公开仓库不适用下方旧同步步骤。
4. 回退时导出任务，保留双方目录。可以打开 SwarmMind-W08-备份或从 v0.8.0-rc.1 另建工作树。旧版无法读 mission/1。重建 Blender 前保留人工改动，见统一工作台文档。

## 旧版本运维归档 · 以下入口和旧同步命令仅供追溯

入口在项目根目录。运行前确认完整解压，中文路径保留，勿单独移动 HTML。离线模式只需现代桌面浏览器；服务模式推荐 Python 3.12，当前仅使用标准库。Mac 双击服务模式-Mac.command，Windows 双击服务模式-Windows.cmd。若系统拒绝启动脚本，保留系统安全设置，改用终端中的 Python 命令。浏览器模式不需要 Node。

## 启停与健康

从工程根目录运行 `python3 -m backend.app --open`。Windows 可将 python3 换成 py -3。本机默认 http://127.0.0.1:8848/ ，浏览器打开 /api/v1/health 应见 version 和 schema。端口已占用加 --port 8850，不结束其他程序。终端 Ctrl+C 停止，页面可关闭。此开发服务仅限本机，禁止绑定公网。无数据库，无远程上传。临时服务日志在终端，需留存时重定向至 runs 目录。备份 JSON 及会话记录到独立目录，不提交个人数据。

- 右上显示“离线模式”时使用本地生成器。显示“后端已核对”代表这次配置已收到 Python 返回并逐项一致。“本地副本”或“比对失败”需导出 JSON，执行 --verify，保留配置和日志，暂停把该次结果作为研究数据。
- 画布空白先核对 frontend 目录完整、JS 已启用，按 0 复位。WebGL 2 初始化失败自动切换 CPU，性能较低。若拖动慢可先减少密度。截图只包含场景和标记。
- 服务报错时先运行 python3 -m backend.app --verify examples/bamboo-2026.json。若端口权限受限可继续离线；不把进程内检查算作监听通过。
- 还原代码可执行 `git worktree add --detach ../SwarmMind-restore v0.3.0-rc.1` 到新的空闲路径。保留原目录和未提交工作。ZIP 用户重新解压到新目录，核对 SHA256SUMS。
- 服务升级前导出 JSON 和记录，保留旧版本，按验收表重建基准场景再切换。不兼容版本必须升级 schema 并提供迁移说明，不能静默变更输入。

## 测试及发布

1. `python3 ops/verify.py` 运行基础检查，输出到 runs 的 UTC 时间目录；Node 不在 PATH 会标注 SKIP。完整数值测试用 Node 22 或 24 和 `python3 ops/verify.py --require-node`。
2. 可选界面逻辑检查需要可解析的 @napi-rs/canvas 0.1.100，使用 --ui。可在独立开发环境运行 `npm install --no-save --no-package-lock @napi-rs/canvas@0.1.100 playwright@1.56.1`，随后 `npx --no-install playwright install chromium`。无需将 node_modules 随软件交付。
3. `node ops/render.cjs runs/images` 生成四幅离屏图。实际 HTTP 浏览器检查运行 `python3 ops/browser.py`，仅在本机随机端口临时启动，用完关闭。真实端口不可用会失败并给出 BLOCKED，不替代双机签收。
4. 按 docs/ACCEPTANCE.md 复核。CI 在仓库配置了 macOS 和 Windows 作业，只有在用户自行决定接入 GitHub 等运行环境后才会执行。远端执行结果以 Actions 作业日志为准。
5. 发布前查看 git status、git log、测试报告、已知问题。发布候选可带明确未验项；正式版要求双机实测、场景互换和图像检查均通过。构建物从干净的 Git 提交产生。每次追加日志，不覆盖先前的实验结果。

## 私有同步

目标为 GitHub 个人账号 Gezhihao-nuist 名下的 SwarmMind。原始 main、七个发布标签和项目作者标识一起保留。无需向任何人发出邀请。该命令不会改动仓库成员、改写历史、将代码公开或读取令牌内容。首次推送包含 .github/workflows/check.yml，可能触发两平台 CI。私有仓库的 Actions 运行按账号设置计量。

需要包含 .git 的完整项目、Git 和官方 GitHub CLI（https://cli.github.com/）。在本机使用本人账号进行浏览器授权，已授权且有 workflow 写权限可跳过登录命令。不要把口令、验证码或令牌贴入聊天或项目。

    gh auth login --hostname github.com --web --git-protocol https --scopes workflow
    python3 ops/sync_github.py

Windows 使用 py -3 代替 python3。脚本检查 origin、main 工作区、gh 当前身份及仓库属性。仅在 API 给出 404 时尝试新建私有库。非空仓库必须有本地可验证的祖先 main，标签不可冲突。一次原子推送八个引用，随后逐一比对远端 SHA。提示失败时先检查登录与网络、权限和远端历史，禁止强推。

## W03 复算与回退

- 运行 python3 -m backend.app --radio examples/radio.json，或把路径改为浏览器下载的整个通信快照。成功时输出完整重算结果，失败时返回非零状态。输出请写到新文件，不要覆盖输入。浏览器的通信复算超时为 90 s，极端样例推荐使用 CLI。
- 运行 python3 ops/audit_radio.py 可重建实验。MATLAB 中从根目录执行 run('ops/audit_radio.m') 检查静态预算和两跳速率。MATLAB 仅用于独立复核，不是程序运行依赖。
- 回退到 v0.2.0-rc.1 时，保留 W03 的快照并使用 W03 打开。既有 world 和 trace 样例可直接重用。脚本 ops/sync_github.py 随本版改为核对三个标签，推送前先复核个人账号、私有仓库和本地提交。

## W04 运行与回退

1. 运行 python3 -m backend.app --deploy examples/deploy.json，或以下载的完整实验替代样例。运行 python3 ops/verify_deploy_exports.py 检查归档，传入下载 JSON 路径可核对同目录、同前缀两份 CSV。浏览器若给重名文件增加序号，先在新目录用相同前缀整理副本。
2. 运行 python3 ops/audit_deploy.py 生成 16 组结果与消融。输出另存新文件，保留原件。node ops/render_deploy.cjs runs/w04 依赖画布包，用默认场景重绘对照图，中文字体随系统有差异。
3. 浏览器复算超时为 120 秒。大场景可以先缩短步数或在 CLI 复核。取消会停止本页等待，单进程开发服务可能继续完成已接收的请求。不要把墙钟计算耗时当成仿真恢复用时。
4. 回退到 W03 前导出实验与操作日志。使用前述独立工作树或上一版备份，部署报告留给 W04 打开。同步脚本在本版核对 main 与四个标签，离线验证和本地发布均不会自动上传。

## W05 至 W07　复算、打包和回退

- python3 -B ops/preflight.py 适用于完整解压目录。它读取文件校验清单、默认单组报告、全部批次汇总和四个抽样。发现版本差异时先检查用户修改，不重新生成清单来消除失败。
- python3 -m backend.app --batch examples/batch.json 可重算 96 组。若要核对已有数据，改用 evidence/W05/validation.json。python3 ops/analyse_batch.py evidence/W05/validation.json runs/review 生成分组、明细和离线副本。node tests/batch.cjs 做另一实现的全量比对，node ops/bench.cjs 复测计算耗时。均在工程根目录执行。
- 干净、带 v0.7.0-rc.1 标签的 Git 工作树执行 python3 -B ops/package_release.py。程序先自检，再按受版本控制的工作树文件逐项写入 dist 下的 ZIP，保留 .cmd 换行和 .command 权限，若同名包存在会停止。换新目录解压后再运行自检。压缩包没有提交历史或认证信息。归档时将哈希另存于独立发布记录。
- 按需回退到 v0.5.0-rc.1 或 v0.4.0-rc.1，使用 git worktree add --detach ../SwarmMind-W05-copy v0.5.0-rc.1 之类的命令，选择未占用的新目录。回退前导出用户实验。旧版不能直接打开新增页面。
- 同步脚本仅适用于有 Git 历史的个人项目。W07 检查 main 与七个版本标签。打包、演示和自检都不会登录或上传。远端工作流的结果应另附作业链接，不能沿用旧版本的通过记录。

## W07　回放与复算

入口 /rescue.html。服务只监听本机。增强信道每次计算六个单独请求，等待计算进度结束后导出。离线包保留全部预设。自检需 Python 3.9 或更新版本，推荐 3.12。W07 自检包含共享表更新数和 701、601 三条轨迹的逐帧核对。追加验证使用 --confirm，训练和各数据集的复现命令见[技术记录](../docs/灾区通信重建.md)。

发生版本冲突时保留导出，转到新目录执行 git worktree add --detach ../SwarmMind-W06-copy v0.6.0-rc.1 或另解压 W06 包。W06 不读取 W07 的新增报告。不要让旧版自检脚本指向新版文件。私有同步是独立操作，当前发布仅作本机校验。

## 0.8 动态救援　W08 至 W12 首轮联调

- 双击 dynamic.html 可完全离线运行。后台核对需在已有本机启动器打开的工作台选择动态救援，服务路径为 /dynamic.html。CLI 使用 --dynamic。详见[复算步骤](../docs/动态救援.md)。全量检查含新增跨实现逐帧对照，preflight 含默认双策略报告。
- 打包使用 v0.8.0-rc.1 的干净检出。回退前另存本次 JSON，使用上一版备份或在空闲目录执行 git worktree add --detach ../SwarmMind-W07-copy v0.7.0-rc.1。旧版无法读取动态实验 JSON。
- 本地完整历史与发布包都含私人文稿。旧版私有同步脚本不得用于当前公开仓库。公开更新应从公开分支单独整理代码与实验，并检查全部新增提交的文件清单。

## rc.3 浏览器测试

在项目根目录运行 `python3 -B ops/browser.py`。默认使用 Playwright 管理的 Chromium。已有独立测试浏览器时，可将环境变量 `SWARMMIND_CHROMIUM` 设为其可执行文件的绝对路径。仅测试进程使用该设置。页面初始化完成后检查 DOM 标识，气象图层的开关不会更改天气状态或仿真时刻。
