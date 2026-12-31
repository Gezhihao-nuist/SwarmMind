# SwarmMind 群智 · 应急通信仿真

**基于无人机集群的应急通信网络自适应部署与仿真系统设计**

0.14.0-rc.1 · 2026-12-31 · 本科毕业设计候选版

打开 [启动.html](启动.html)，从全国地形图选择一块区域，设置无人机和人员规模，点 **自动建模并开始仿真**。进入三维场景后，可跟踪地面人员、观察机群调整，比较悬停与自适应两种策略。

## 对照本地地貌

联网选区会自动获取 2025 年卫星合成图。在地图左下点“对照原图”检查道路和岸线，再点“恢复叠加”。进入仿真后点“只看模型”可暂停并隐藏演练标记。切换卫星影像保留仿真时刻和通信计算结果。数据稀疏处可导入带坐标的正射影像和建筑 GeoJSON。

[W14 选区与精度记录](evidence/W14/验收.md) · [数据要求与来源](docs/REGION.md)

## 第一次使用

1. 解压完整目录。联网时可点选、框选、搜索地名，或输入 WGS84 经度和纬度，例如 `87.62,43.82`。离线可选汶川、南京、重庆。
2. 选边长 500 米至 5 公里，填入 1–144 架无人机、1–480 人、固定人员占比和灾情方案。无需搭建道路或楼房。
3. 开始仿真，在左栏核对已服务人数和联网机数。“场景设置”调整参数，“重新选区”更换位置。导出实验后可脱网复算。

全国范围按需取局部，能否读到数据取决于网络和当地数据完整度。地物为简模，楼高、用户和灾情含模拟值。没有可用路网时会标记模拟步行，缺高程时停止。研究用途，不适用于救援调度。

[选区与坐标说明](docs/REGION.md) · [复现实验](examples/region.json) · [验收记录](evidence/W13/验收.md) · [接口](docs/API.md) · [运维](ops/README.md) · [研发日志](DEVELOPMENT_LOG.md)

本机服务模式可另做 Python 复算。macOS 运行 `python3 -m backend.app --open`，Windows 运行 `py -3 -m backend.app --open`。直接打开网页无需安装 Blender。当前实机测试为 macOS。

卫星影像 EOxCloudless [https://cloudless.eox.at](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2025)，[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。高程 Mapzen / USGS / NOAA。地名 GeoNames（CC BY 4.0）。地物 OpenFreeMap / OpenMapTiles / © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（ODbL）。[来源和适用范围](docs/REGION.md)。

## 历史版本

历史文档中的建造入口仅适用于相应旧版。旧实验可从首页导入。公开版保留代码、实验和研发记录，研发日志中的提交编号对应本地开发库。公开版的文件清单与校验值独立计算。
