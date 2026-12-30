# SwarmMind 群智 · 城市建造与应急通信仿真

**基于无人机集群的应急通信网络自适应部署与仿真系统设计**

0.12.0-rc.1 · 2026-12-30 · 本科毕设软件候选版

在同一张地图上建造街区、安排灾情、观察人员和机群，再依据失联位置和疏散进展修改方案。

![汶川 5 km 选区 · Blender 静态预览](evidence/W12/wenchuan.jpg)

高程来自 Mapzen / USGS，地物 © OpenStreetMap 贡献者。建筑为包络简模，演练地块与人口均为模拟。

[地形选区手册](docs/TERRAIN.md) · [汶川草图](examples/wenchuan.json) · [Blender 工程](models/city/Wenchuan.blend) · [实验及验收](evidence/W12/验收.md)

## 直接开始

1. 完整解压后打开 [启动.html](启动.html)。可离线运行。首次显示晴湾新城。点“真实地形”选汶川、南京紫金山、重庆，或按地名、经纬度、地图框选生成新区域。新区域需要联网。点击左上城市名可切换河谷、林地、海湾，可以保留路网自行划区，也可以从空地起步。
2. 点“俯视”，拖动绘制直线、弧线和环路，点击“沿街发展”或手动放住宅和安置点。点“断路影响预览”查看哪些地块到不了安置点。选择“网关”可移动通信塔，选择“断路点”指定道路中断位置。每笔修改可撤销。
3. 点“开始仿真”。跳到 03:00 查看通信、安置和滞留状态。点击人员查看接入和回传，打开“实验对比”查看同一场景下自适应与定点两组结果。
4. 点“返回建造”继续调整，下次仿真会从起点重算。城市草图和实验记录都可以下载为 JSON。换电脑时用城市菜单里的“导入城市或实验”。

## 设计你自己的街区

[建造说明](docs/自由路网.md) · [晴湾草图](examples/bay.json) · [实测记录](evidence/W11/验收.md)

## 一组可重做的 W10 兼容实验

依次导入 [单通路](examples/cut.json) 和 [增加绕行支路](examples/detour.json)，各自开始仿真并跳到 03:00。比较“已服务人数”和“已安置 / 待通行”。再把进度拖到 10:00，判断少等待是否意味着更快抵达。详见 [验收记录](evidence/W10/验收.md)。

## 工程资料

- [使用手册](docs/使用手册.md) · [建城与仿真模型](docs/自由路网.md) · [接口](docs/API.md) · [运维](ops/README.md)
- [晴湾新城工程](models/city/Bay.blend) · [Blender 模块库](models/city/CityKit.blend) · [从城市 JSON 生成 Blender 工程](models/city/assemble.py)
- [研发日志](DEVELOPMENT_LOG.md) · [待验项](TODO.md) · [默认实验](evidence/W11/bay.json)

本机服务模式仍是同一页面，额外支持后台复算。macOS 可运行 `python3 -m backend.app --open`，Windows 可运行 `py -3 -m backend.app --open`。建城和仿真无需安装 Blender。实测来源高程与演练要素、简化传播与机群模型仅用于软件研究。历史实验保留原口径。完整本地仓库和发行包含私人文稿，请勿直接公开。
