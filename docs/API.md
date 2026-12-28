# 数据契约　swarmmind.world/1

## 本地服务

客户端发送 UTF-8 application/json。仅允许本机 Host，入站请求体上限 2,000,000 字节。没有账户、远程访问或数据库。不要把开发服务暴露到局域网。

| 方法与路径 | 请求 | 成功响应 |
|---|---|---|
| GET / | 空 | 启动页，前端仅提供列入白名单的资源 |
| GET /api/v1/health | 空 | version、schema |
| POST /api/v1/world | 与 examples/base.json 相同的七字段对象 | 完整场景 |
| POST /api/v1/simulate | examples/patrol.json 格式的运行配置 | 完整轨迹 swarmmind.trace/1 |
| POST /api/v1/verify | 导出的完整场景 | valid 为 true 以及 schema |

失败返回 error 消息。400 参数、内容或主机不匹配；404 未知路径；405 错误方法；413 无有效长度或超过上限；415 非 JSON。POST /verify 重新生成后比较结构与数值，不能证明文件作者身份。

## 输入与输出

kind ∈ bamboo / plain / city / hills；seed 为 0 至 4294967295；size 为 120、180 或 240 米；relief 为 0–30 米；density 为 0–100；drones 为 1–100；users 为 0–500。除枚举字符串外均为整数，七个字段必须完整，不接受扩展键。更换场景预设会重置起伏和密度。示例参数见 ../examples/base.json。

- schema 为 swarmmind.world/1，config 为原始七字段，grid 为 48，heights 为自西南向东逐行向北的 49×49 共 2401 个高度值。
- objects 单项为 [类别, X, Y, 基底 Z, 半径或方形半边长, 高度, 装饰编号]。类别为 bamboo、tree、block。树冠不参与初始占地判定。
- nodes 单项为 [编号, X, Y, Z]。GW 在前，随后 U01 等无人机，最后是 P001 等用户。所有坐标和高度均为厘米整数。西南地面投影点为水平原点，Z 相对统一的零高程。
- swarmmind.session/1 是另一个独立会话文件。records 按顺序保存 ISO 时间、事件、配置和对应的相机或图层等附加信息，仅供追踪，尚不提供完整交互回放。
- 场景名称和时间不参与确定性比较。不同操作系统上的像素与字体可以不同，几何字段必须完全相同。

## 版本控制

影响场景含义、数据结构或生成序列的变更必须更新契约版本和迁移测试。当前只支持版本 1 的最终候选生成规则，开发中修复初始间距缺陷之前的非常规样例不保证兼容。

## W02　swarmmind.trace/1

POST /api/v1/simulate 与 python3 -m backend.app --simulate examples/patrol.json 接收相同的配置。请求严格包含 config（W01 七字段）、mode（patrol 或 hover）及 steps（整数 0–600）。服务只接收小型运行配置，不执行客户端代码。高负载计算可能使本地单进程服务暂时无法响应其他请求。

响应保留三个输入字段，并添加 schema、step_ms=500、frames。frames[0] 是初态，共 steps+1 帧。帧按无人机编号顺序保存 [id,x,y,z,vx,vy,vz,hold]。位置单位 cm，速度单位 cm/步。hold 取空字符串、bounds、terrain、object、peer，分别表示未拦截、越界、地形、障碍物、机间距离。静态对象由 config 重建。时间由帧号乘 0.5 秒确定。CSV 按时间和无人机展开，位置单位 m，速度 m/s。

浏览器只在本地导入不超过 5 MB 的场景或轨迹，轨迹经相同配置重算并逐字段核对才可加载。当前轨迹编码对应 v0.2.0-rc.1 的运动逻辑。对比结果不能用于证明文件作者。切换策略、修改场景或归零会清空已生成的轨迹。导出的轨迹包括时间轴游标之后已经生成的帧，场景导出始终只有初态。

开发接口 Simulation(world, mode).step(controller) 允许本地研究代码传入一个纯函数，输入为 Local 只读局部观测，输出为三个目标速度整数。默认策略由 mode 选择。自定义控制器不通过网络传输，跨端轨迹交换仅支持内置两策略。

## W03　swarmmind.radio/1

POST /api/v1/radio 或 python3 -m backend.app --radio examples/radio.json。输入严格为 config、mode、steps（沿用 W02，到目标帧为止）及 radio。服务重建运动后仅输出目标帧，拒绝客户端自带坐标。

radio 所有键必填。access_dbm、backhaul_dbm 为各段发射功率整数 −20…30 dBm。min_access_db、min_backhaul_db 为各段 SINR 门限整数 −10…50 dB。interference_dbm 为每段独立的外部带内干扰总功率，null 或 −120…−50 的整数 dBm。building_db 为穿过建筑的单次总附加损耗整数 0…40 dB。failed 为空字符串或场景中的一个无人机 ID。完整示例见 examples/radio.json。

响应包含 schema、request 及下列字段。JSON 小数最多六位，浮点比较允许绝对误差 0.000001。所有 ID 沿用世界契约。

- stats 含 total、access、served、isolated、outage 人数，online 为可到 GW 的无人机数。access_pct、coverage_pct 分母为 total，无用户时均为 null。share_mbps 为每个有效用户估计速率，sum_mbps 为总和，bottleneck 指示 access、backhaul 或 none。reference 为同帧无故障 stats。
- critical 是无故障图中移除后使最多其他原在线无人机失联的节点 id 和 lost 数，无此节点为 null。只使用图连通性，非用户损失排名。
- routes 按无人机 ID 给出从本机到 GW 的路径，失联或故障为 null。links 列出所有达标回传无向边（a、b）。链路预算包含距离 distance_m、总损耗 loss_db、接收 rx_dbm、噪声 noise_dbm、snr_db、sinr_db、capacity_mbps 和建筑相交 blocked。
- users 每项含 id、status（served、isolated、outage）、via 和 budget。有效用户给出接入机及预算，孤岛或无信号时仅为最优探测对象，不代表已接入。无活动发射机时两者为 null。
- grid 为 40×40 行列，按从南向北、从西向东的格心取地面以上 1.5 m。null 标记建筑占地，−1 无达标接入，−2 仅能接入孤岛，其余为有效链路 SINR 超过门限的百分之一 dB 数。网格不参与人数统计。

浏览器通信 JSON 记载同一响应，取其中 request 即可交给 CLI。通信 CSV 按用户展开，仅供分析。W01 场景和 W02 轨迹格式保持原样，独立于通信参数。

通信快照也可直接从顶部导入。前端先从请求重建第 0 步至快照所在步的运动，再校验全部通信字段，一致才切换场景、策略、游标和参数。快照不包含后续帧。CLI 也可直接指定整个快照进行重算并核对，不必提取 request。校验只用于一致性，不能证明来源。
