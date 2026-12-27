# SwarmMind 群智　集群仿真 0.2.0-rc.1

**课题**　基于无人机集群的应急通信网络自适应部署与仿真系统设计

**阶段**　W02 多智能体运动仿真 · 发布候选 · 纯软件仿真 · 2026-12-27

## 一分钟开始

1. 在完整项目文件夹中双击 [启动.html](启动.html)。本地打开无需 npm、Python、联网或服务器。侧边栏可选竹林、平原、城市和丘陵。
2. 输入种子 2026，调节边长、起伏、密度、无人机数和用户数。滑杆松开或输入框按 Enter 后重建。左键旋转，右键平移，滚轮缩放。俯视模式左键平移。点选无人机查看坐标，按 0 复位镜头。
3. 选择局部巡航，点击运行。每步 0.5 秒，最多 600 步。单击无人机查看高度、速度、邻机与附近障碍物。拖动时间轴回看，按单步前进。可切换定点悬停作对照。
4. “轨迹 JSON”保存所有已生成帧，“导入 JSON”将重算并校验后回放。CSV 含每步位置、速度、保护停步原因。修改场景、策略或归零会清空轨迹，实验结束请先导出。
5. “导出场景”保存可复现的 JSON。把同一个 JSON 交给另一台设备打开的编辑器导入。相机按钮保存场景 PNG。“操作记录”可导出会话事件，刷新会清空未导出记录。日志不能作为场景导入。
6. 可选 Python 服务模式使用根目录对应系统的启动器，或执行下方命令。右上角“后端已核对”表示场景已经与 Python 对比通过。点击底部“后端复算”可另行检查当前轨迹。

**阅读图例**　青色四旋翼是无人机，橙色为本步受保护停步，金色虚线圈为所选机的同高感知范围，白点是用户，金色天线是网关。虚线只是标记到地面的垂线，没有计算无线链路。网格间距为边长的 1/12。图标不按实物比例绘制。竹林浅色带仅用于辨向。障碍物以场景数据为准。

![默认场景离屏图](evidence/bamboo.png)

## 命令行

在项目根目录执行，Windows 可将 python3 替换为 py -3。推荐 Python 3.12。生成标准样例、校验、启动本地服务和测试可独立执行。

```sh
python3 -m backend.app --generate --config examples/base.json > my-world.json
python3 -m backend.app --verify examples/bamboo-2026.json
python3 -m backend.app --simulate examples/patrol.json > my-trace.json
python3 -m backend.app --open
python3 ops/verify.py
```

旧版 Windows PowerShell 重定向可能改变编码，建议在 cmd 中生成 JSON。服务默认在 127.0.0.1:8848 监听，Ctrl+C 停止。详见 [运维手册](ops/README.md)。

## 工程导航

| 负责方向 | 实现 / 记录 |
|---|---|
| 产品与验收 | [需求](PROJECT_REQUIREMENTS.md)、[里程碑](ROADMAP.md)、[待办](TODO.md) |
| 架构 | [系统边界](ARCHITECTURE.md)、[决策及取舍](docs/DECISIONS.md)、[接口](docs/API.md) |
| 前端 | frontend 目录的 app、theme、mesh、renderer、overlay、world、motion、playback |
| 后端 | backend/app.py，提供 CLI、开发服务、数据校验 |
| 算法 | algorithms/world.py、algorithms/observation.py、algorithms/motion.py、[数学模型](MATHEMATICAL_MODELS.md)、[研究依据](RESEARCH.md) |
| 测试 | tests、examples、[实验记录](EXPERIMENTS.md)、[验收单](docs/ACCEPTANCE.md)、evidence 原始输出 |
| 运维 | ops、.github/workflows/check.yml、[研发规范](CONTRIBUTING.md) |
| 追溯 | [开发日志](DEVELOPMENT_LOG.md)、[变更记录](CHANGELOG.md)、Git 提交及标签 |

## 使用边界

当前可重建场景、执行局部巡航与定点悬停。平台统一裁决，单机独立提出动作。保护停步不等于碰撞，几何感知不等于通信。尚无无线覆盖计算、故障自愈或 AI 训练。当前实际技术栈为浏览器原生 WebGL 2 / CPU 三维渲染、JavaScript 和 Python 标准库。尚未引入 Vue、Three.js、FastAPI。macOS 数值与离屏检查、本机 HTTP 和 WebGL 2 浏览器抽查已做。Windows 实机与跨机交换仍须验收。禁止据本版截图推断应急通信性能。
