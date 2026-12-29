# SwarmMind 群智　应急通信仿真 0.8.0-rc.1

**课题**　基于无人机集群的应急通信网络自适应部署与仿真系统设计

**阶段**　W08 至 W12 动态救援首轮联调 · 发布候选 · 纯软件仿真 · 2026-12-29

## 直接开始

- **动态救援**　双击 [dynamic.html](dynamic.html) 即可离线运行。默认 1 km、25 架、240 人，点击播放或跳到 03:00，切换动态调度与定点悬停。点“定位最长中断”可找到失联人员。地图支持 500 m、1 km 和 2 km，单场最多 480 人。可调节固定占比并手动加入局地风雨、洪水封桥和无人机电台故障。
- **实验边界**　新页面独立验证二维几何覆盖和回传，未沿用旧版增强信道。保留原三维实验。见 [模型、用法及失败样本](docs/动态救援.md)、[24 组配对数据](evidence/W08/pairs.csv)、[逐人核查](evidence/W08/users-2km.csv)、[验收记录](evidence/W08/验收.md)。

## W07 三维灾区重建

- **三维入口**　打开 [rescue.html](rescue.html)。“城市街区 · 701”选历史搜索，点故障帧再点确认恢复。换到 601，改选延迟搜索，在同场景对照中核对末帧原用户留存。支持全景、俯视、跟随和第一视角。
- **修改参数**　离线自带 72 份回放。双击对应平台的服务模式启动器后，从工作台进入“灾区重建”，点“自定义实验”可计算六组结果。学习模型在评估时冻结。
- **研究与复现**　[灾区通信重建](docs/灾区通信重建.md) · [首轮 544 行](evidence/W07/trials.csv) · [追加 432 行](evidence/W07/confirm/trials.csv) · [恢复后逐帧复核](evidence/W07/confirm/retention.csv)。追加验证中，原协同、历史搜索、学习、延迟搜索分别有 11、14、15、17 组在确认后一直达标，受损分母均为 20。实测信道标定、实机飞行和 Windows 验收尚未完成。

## W06 论文初稿与原始实验

- **答辩演示**　打开 [demo.html](demo.html)，从第 9 步切换到“中继故障”，观察接入 59 人但有效服务为零的原因。另有城市反例和恢复后再次失联的回放。
- **操作与验证**　[使用手册](docs/使用手册.md) · [本机验收记录](evidence/W06/验收.md) · [双机核对单](docs/ACCEPTANCE.md)

- **论文数据**　[完整报告](evidence/W05/validation.json) · [逐项明细](evidence/W05/samples.csv) · [分组结果](evidence/W05/groups.json)

整个文件夹可离线打开。先完整解压再使用。可选自检入口为自检-Mac.command 和自检-Windows.cmd，需 Python 3。Windows 本版尚未实机签收。

## 配对实验

点击 [lab.html](lab.html) 或主页「配对实验」。默认展示 96 组归档。打开「配置实验」可改环境、种子、故障机和步数，离线完成实验。选择「故障后跌破门槛」可查看 20 组受损样本，逐行点「三策略回放」可回到同一案例。下载 JSON 后可再次导入复算。详见 [实验报告](EXPERIMENTS.md)。

## 一分钟演示协同部署

1. 在完整工程中双击 [启动.html](启动.html)，点 **协同部署**。默认使用竹林、种子 2026、10 架无人机和 60 位用户。三种策略从相同初始位置起算，沿用通信页参数，主场景会暂停。未指定故障时优先选初态的关键中继，没有关键中继时选 U01。可手动改成无故障。
2. 默认显示第 120 步的回传协同结果。点 **事件帧**，U02 在第 10 步关闭，无人能连到网关。退一步可看到故障前的 60 人。按 **回放** 或拖动时间轴，点右侧任一策略可在同一时刻比较地图。
3. 第 18 步协同组确认恢复，距故障 4.0 秒。局部贪心也曾恢复，但到第 120 步仅剩 15 人。协同组此时为 59 人。恢复判据为原用户连续 3 帧留存至少九成，默认门槛 54 人。表中平均覆盖按事件帧至末帧的全部用户计算。
4. **实验 JSON** 可复算和重新导入。**指标 CSV** 供作图，**轨迹 CSV** 记录每机位置、速度和停步原因。服务模式可点 **后端复算**。离开实验页前先导出，返回时原场景的时间轴不变。直接导入 [默认完整实验](evidence/W04/default.json) 可重现本例。

![三组同场景末帧及随时间变化的覆盖率](evidence/W04/comparison.png)

[16 组实验及失败分析](EXPERIMENTS.md) · [部署模型](MATHEMATICAL_MODELS.md) · [浏览器实测](evidence/W04/browser.md) · [验收表](docs/ACCEPTANCE.md)

## 通信中断的单帧检查

1. 双击 [启动.html](启动.html)，点顶部 **通信**。使用默认竹林、种子 2026、第 0 步。若面板折叠，点左上角面板按钮。正常时 60 人都可达网关。选中 P001 可追踪下行路径 GW → U02 → U01 → P001。
2. 点左侧 **断开关键中继 U02**。接入覆盖仍有 98.3%，有效覆盖降到 0%。59 名用户成为孤岛，另外 1 人信号未达标。点 **恢复通信** 后同帧回到 60 人。关闭的是电台，飞行轨迹保持不变。
3. 点击运行或单步，观察随位置变化的覆盖与路由。更改接入、回传功率与 SINR 门限会暂停当前帧。青蓝色由暗到亮表示有效接入余量增加，橙色为回传孤岛，暗红为盲区，深灰为建筑格。实线为网关路由树，黄色路径标出选中节点的路由，虚线是当前用户的接入或探测段。
4. 左侧 **通信 JSON** 仅保存当前步的复算输入与网络结果。顶部导入会重建到该步并校验结果，未保存的后续轨迹会丢失。**用户 CSV** 可逐人分析，摄像机按钮保存覆盖图。右上“后端已核对”只代表初始场景。服务模式另点 **核对通信快照** 对比网络，底部“后端复算”只对比轨迹。
5. 点透视或俯视返回场景设置。切换场景会清除故障，保留无线参数，可用通信页的恢复默认还原。导入 [已存故障样例](evidence/W03/browser-radio.json) 也可直接复现第二步。

![城市第 0 步覆盖图](evidence/W03/city.png)

[通信建模与手算](MATHEMATICAL_MODELS.md) · [三组对照实验](EXPERIMENTS.md) · [验收与复测](docs/ACCEPTANCE.md) · [通信数据契约](docs/API.md)

## 场景和运动

1. 在完整项目文件夹中双击 [启动.html](启动.html)。本地打开无需 npm、Python、联网或服务器。侧边栏可选竹林、平原、城市和丘陵。
2. 输入种子 2026，调节边长、起伏、密度、无人机数和用户数。滑杆松开或输入框按 Enter 后重建。左键旋转，右键平移，滚轮缩放。俯视模式左键平移。点选无人机查看坐标，按 0 复位镜头。
3. 选择局部巡航，点击运行。每步 0.5 秒，最多 600 步。单击无人机查看高度、速度、邻机与附近障碍物。拖动时间轴回看，按单步前进。可切换定点悬停作对照。
4. “轨迹 JSON”保存所有已生成帧，“导入 JSON”将重算并校验后回放。CSV 含每步位置、速度、保护停步原因。修改场景、策略或归零会清空轨迹，实验结束请先导出。
5. “导出场景”保存可复现的 JSON。把同一个 JSON 交给另一台设备打开的编辑器导入。相机按钮保存场景 PNG。“操作记录”可导出会话事件，刷新会清空未导出记录。日志不能作为场景导入。
6. 可选 Python 服务模式使用根目录对应系统的启动器，或执行下方命令。右上角“后端已核对”表示场景已经与 Python 对比通过。点击底部“后端复算”可另行检查当前轨迹。

**阅读图例**　青色四旋翼是无人机，橙色为本步受保护停步，金色虚线圈为所选机的同高感知范围，白点是用户，金色天线是网关。虚线只是标记到地面的垂线，通信结果在单独视图中查看。网格间距为边长的 1/12。图标不按实物比例绘制。竹林浅色带仅用于辨向。障碍物以场景数据为准。

![默认场景离屏图](evidence/bamboo.png)

## 命令行

在项目根目录执行，Windows 可将 python3 替换为 py -3。推荐 Python 3.12。生成标准样例、校验、启动本地服务和测试可独立执行。

```sh
python3 -m backend.app --dynamic examples/dynamic.json > my-dynamic.json
python3 -m backend.app --dynamic my-dynamic.json
python3 -m backend.app --generate --config examples/base.json > my-world.json
python3 -m backend.app --verify examples/bamboo-2026.json
python3 -m backend.app --simulate examples/patrol.json > my-trace.json
python3 -m backend.app --radio examples/radio.json > my-radio.json
python3 -m backend.app --radio evidence/W03/browser-radio.json
python3 -m backend.app --deploy examples/deploy.json > my-deploy.json
python3 -m backend.app --deploy my-deploy.json
python3 ops/verify_deploy_exports.py
python3 ops/audit_deploy.py > my-audit.json
python3 -m backend.app --batch examples/batch.json > my-batch.json
python3 -m backend.app --batch my-batch.json
python3 -m backend.app --rescue examples/rescue.json > my-rescue.json
python3 -m backend.app --rescue my-rescue.json
python3 -B ops/preflight.py
python3 -m backend.app --open
python3 ops/verify.py
```

旧版 Windows PowerShell 重定向可能改变编码，建议在 cmd 中生成 JSON。服务默认在 127.0.0.1:8848 监听，Ctrl+C 停止。详见 [运维手册](ops/README.md)。

## 工程导航

| 负责方向 | 实现 / 记录 |
|---|---|
| 产品与验收 | [需求](PROJECT_REQUIREMENTS.md)、[里程碑](ROADMAP.md)、[待办](TODO.md) |
| 架构 | [系统边界](ARCHITECTURE.md)、[决策及取舍](docs/DECISIONS.md)、[接口](docs/API.md) |
| 前端 | frontend 目录的 app、theme、mesh、renderer、overlay、world、motion、playback、radio、network、deploy、trials、batch、lab、archive、demo、disaster、recordings、rescue、dynamic、dynamic-map、dynamic-ui |
| 后端 | backend/app.py，提供 CLI、开发服务、数据校验 |
| 算法 | algorithms/world.py、algorithms/observation.py、algorithms/motion.py、algorithms/radio.py、algorithms/deploy.py、algorithms/batch.py、algorithms/channel.py、algorithms/rescue.py、algorithms/dynamic.py、[数学模型](MATHEMATICAL_MODELS.md)、[研究依据](RESEARCH.md) |
| 测试 | tests、examples、[实验记录](EXPERIMENTS.md)、[验收单](docs/ACCEPTANCE.md)、evidence 原始输出 |
| 运维 | ops、.github/workflows/check.yml、[研发规范](CONTRIBUTING.md) |
| 追溯 | [开发日志](DEVELOPMENT_LOG.md)、[变更记录](CHANGELOG.md)、Git 提交及标签 |

## 使用边界

W04 至 W06 验证静态用户、单个持续故障下的局部启发式部署。协同组使用可达邻居的广播，假设低速信标接收门限比业务低 6 dB。将信标优势改为 0 dB 后，W04 开发样本中 0/5 组确认恢复，W05 验证样本为 3/20 组。W07 另有共享表格 Q 学习、有限搜索、增强传播与队列，沿用静态用户和单故障范围。所有研究数据均来自软件仿真，未验证完整协议开销或实景泛化。Mac 浏览器和数值检查已完成，本版 Windows 实机、跨机互换和导师评审待验。
