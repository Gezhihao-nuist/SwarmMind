# 场景、轨迹、通信与部署数据契约

## 本地服务

客户端发送 UTF-8 application/json。仅允许本机 Host，/api/v1/mission 请求体上限 4,000,000 字节，其余接口 2,000,000 字节。没有账户、远程访问或数据库。不要把开发服务暴露到局域网。

| 方法与路径 | 请求 | 成功响应 |
|---|---|---|
| POST /api/v1/mission | examples/mission.json | 当前工作台的 swarmmind.mission/1 双策略记录 |
| GET / | 空 | 启动页，前端仅提供列入白名单的资源 |
| GET /api/v1/health | 空 | version、schema |
| POST /api/v1/world | 与 examples/base.json 相同的七字段对象 | 完整场景 |
| POST /api/v1/simulate | examples/patrol.json 格式的运行配置 | 完整轨迹 swarmmind.trace/1 |
| POST /api/v1/radio | examples/radio.json | 通信快照 swarmmind.radio/1 |
| POST /api/v1/deploy | examples/deploy.json | 部署报告 swarmmind.deployment/1 |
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

## W04　swarmmind.deployment/1

POST /api/v1/deploy 与 python3 -m backend.app --deploy examples/deploy.json 使用相同请求。严格四个键 config、radio、steps、fault_step。前两个沿用 W01 和 W03，radio.failed 是全程统一的故障机，空串代表无故障部署对照。1 ≤ fault_step ≤ steps ≤ 600，均为整数。拒绝自带坐标、动作或策略代码。第 fault_step 帧开始停用该机的电台，首次新位置出现在下一帧。无故障时以相同步号启动部署。

响应含 schema、request、step_ms=500 和 runs，固定次序 fixed、greedy、cooperative。每组有 policy、series 和 summary。每个序列含 0 到 steps 共 steps+1 行。每行含 step、served（有效人数）、retained（故障前有效用户中当前仍有效的人数）、access、online、sum_mbps、distance_m（累计三维航程）、holds（累计保护机步）。汇总含 baseline、target、at_fault、end_served、end_retained、minimum、average_pct（事件帧至结束逐帧有效覆盖率算术均值）、distance_m、holds、state、recovery_s、end_ok。人数分母为全部地面用户，留存阈值只看原用户组。

state 可取 recovered、not_recovered、no_drop、no_baseline、no_fault。仅 recovered 有 recovery_s，等于确认帧与故障帧之差乘 0.5 秒。end_ok 表示末帧原用户留存达标，基线为空时为 null。无用户 average_pct 为 null。无故障时仍可观察部署代价。

实验 JSON 存请求和三组序列，浏览器导入时按请求重算，不接受未核对的坐标或伪造结果。浮点字段允许 0.000001 的绝对差。CLI 也可接收完整实验并核对。每机逐步坐标可从实验页另存。W04 不改变前三个 schema 的含义。

指标 CSV 首行依次为 policy、step、time_s、failed、served、retained、access、online、sum_mbps、distance_m、holds。轨迹 CSV 前四列相同，再记录 id、x_cm、y_cm、z_cm、vx_cm_step、vy_cm_step、vz_cm_step、hold。速度是每步实际位移，hold 为空表示无保护拦截。两表的 failed 在事件前为空。按策略、步号、机号的稳定顺序输出，UTF-8、逗号分隔。JSON 配置是 CSV 的复算依据。保留相同文件名前缀，三者后缀分别为 .json、-metrics.csv、-trace.csv。

## W05　swarmmind.batch/1

POST /api/v1/batch 和 python3 -m backend.app --batch examples/batch.json 接受严格五键。kinds、seeds、faults 是非空、无重复的数组，取四个既有环境、无符号 32 位整数和 U01 至 U10。组合最多 96 个，fault_step 和 steps 取 1 至 600 的整数，前者不超过后者，组合数乘 steps 不超过 11520。环境参数固定见 ADR-05，顺序为环境、种子、故障机、策略。CLI 可输入完整报告核对。HTTP 用配置重算。

报告含 schema、model、step_ms、request、rows、summary。model 标识冻结的数值算法版本。rows 每项为 kind、seed、fault、policy、W04 汇总字段及 early_pct（事件到 10 秒内或末步的平均覆盖，取较短窗口）。policy 依次为 fixed、greedy、cooperative、pilot0、pilot3、unguarded、delay1、loss20。summary 为各项均值、计数和相对贪心配对差。统计只对相同试验计划内的行计算。JSON 可交换复核，CSV 每策略场景一行，空值无数字含义。

## W06　接口冻结

0.6.0-rc.1 保留既有五类数据协议，批次模型固定 W05.1。GET /、/lab.html、/demo.html 分别打开工作台、配对实验和演示，离线对应启动.html、lab.html、demo.html。三者共用 frontend 资源。服务模式只提供列入静态表的页面与前端依赖，未开放文档、测试和证据目录。输入端点和返回字段沿用前述契约。

工作台可使用查询参数 trial=city,601,U02,10,120 定位单例。依次传入环境、种子、故障编号、事件步与末步，按批次预设重建三个主策略。五个额外对照保留在批次报告。导入完整报告需要按输入重算，模型改变时应另设版本，防止混用。

## W07　swarmmind.rescue/1

POST /api/v1/rescue 或 python3 -m backend.app --rescue examples/rescue.json。输入严格十键。kind 为四个旧预设名，seed 为无符号 32 位整数，fault 取 U01 至 U10。policy 取 fixed、greedy、cooperative、search、learned、staged，profile 取 reference 或 fading。pilot_db 取 0、3、6，load_kbps 为每人 16 至 1024 的整数，leakage_db 为 −80 至 −15 的整数，shadow_db 为 0 至 12，offset_db 为 −20 至 20。后两者允许小数，均以 dB 计。固定 10 架、60 人，故障步 10，末步 120。返回 schema、request、step_ms、summary、frames 和模型信息。frames 每步含位置、上游、用户服务、动作及网络指标。归档重算用原始 request。旧端点不变。

GET /rescue.html 提供回放入口。离线回放与 HTTP 响应共用 swarmmind.rescue/1。控制器 staged 为等候 12 个无引导采样的延迟搜索。在 CLI 传入完整报告时复算并对比，POST 只接收十键请求。表格模型使用 local-q/1，episodes 为训练轮次。每个策略独立请求，不修改模型文件。

- positions 为 10 组三维厘米坐标。actions 描述当前采样后准备执行的动作，动作会受到运动保护。parents 共 10 项，值 0 指 GW，1 至 10 对应无人机，−1 为无可用上游。edges 按端点、业务余量 dB、非视距标记排列。
- via 和 margin 均按 P001 至 P060 排列。via 为从 0 开始的无人机下标，−1 为盲区，−2 为可接入孤立节点。margin 为已联网候选中最佳接入余量，缺候选为 null。interference_mw 对有效用户的选中接入链路求和。sum_mbps 是容量上界。goodput_mbps 为实际模拟送达，故障前为空。
- summary 中 baseline 是故障前服务数。state 可能为 no_baseline、no_drop、not_recovered、recovered。recovery_s 为首次确认相对耗时。end_ok 只反映末帧。mean_delay_ms 只含已送达包，零送达时为空。online_frames 统计至少一架无人机可达 GW 的故障后帧数。search_steps 只数 recall、sweep、detour 动作的机步。

## 动态救援 swarmmind.dynamic/1

POST /api/v1/dynamic 与 python3 -m backend.app --dynamic examples/dynamic.json 接收同一 JSON。请求严格匹配样例字段。size_m 取 500、1000、2000，users 为 1 至 480，fixed_pct 为 0 至 100，seed 为 1 至 999999。整数不接受布尔值。events 最多 24 条，at 取 [0,598] 偶数秒，kind 取 storm、flood、outage。仅 outage 要求 uav（从 1 开始的机号，上限依次为 9、25、64）。允许重叠，生效区间左闭右开，分别持续 180、180、90 秒。

返回 schema、request 和 runs（hold、adaptive）。每组含 summary 与 series。series 为 0 至 600 秒每 2 秒的网络与人群指标。初始快照不积分，后续按右端点计服务与失联时间。完整返回可重新送入 CLI 校验。前端另保留可查看的逐个体轨迹，按请求确定性生成，不经网络上传。GET /dynamic.html 现为统一入口别名。旧端点不变。

## W09-U　swarmmind.mission/1

同一入口使用 POST /api/v1/mission，或 python3 -m backend.app --mission examples/mission.json。沿用动态配置，另需整数 access_dbm（5 至 20）和 backhaul_dbm（15 至 30），单位 dBm。返回 schema、request、runs。每个策略沿用按两秒采样的 series 与 summary，新增每帧 blocked（最近可达机与用户之间被主楼遮挡的近距候选人数，详见模型）。CLI 接受完整 JSON 进行严格复核。以旧版输入运行旧端点可复算历史实验。新版入口、兼容链接及服务主页共用一份 HTML。

## W10-C　swarmmind.mission/2

POST /api/v1/mission 和 --mission 延用原请求并添加 city。city 包含 name、terrain（harbor / plain / valley）、zones（100 个字符按行排列）、roads（已排序且唯一的 0…219 号路段）、gateway（0…120 号交叉口）、closure（中断路段编号或 null）。横向段号为行 × 10 + 列，纵向段号为 110 + 行 × 11 + 列。无 city 时仍按原版 /1 复算。独立城市草图使用 swarmmind.city/1，允许未接通的半成品。

### W11 自由街道布局

保留 city/1 草图和 mission/2 实验容器。city 使用 name、terrain、gateway、closure 与 streets、lots 六项。与 W10 的 roads、zones 互斥。streets 最多 1200 段，每段 [x,y,u,v,w]，坐标为 0 至 1000 的整数，宽度类别 w 为 1 或 2。编辑器切分交叉口，节点以相同端点为准。closure 为街段下标或 null。lots 最多 700 块，每块 [中心 x,中心 y,整数角度 0…359,用地编码]，遵循原用途表。网关保持 W10 的 121 个站位。服务端按传入端点求路，不根据投影视觉交叉自动补节点。样例 examples/streets.json。

## W12 选区快照

沿用 city/1 草图、mission/2 请求及本机复算。街道城市可附下列 geo 对象，仅搭配 terrain=plain（禁用虚构水域）。示意省略其余样点，完整数据由地形入口保存。
```json
{"lonE6":103590400,"latE6":31477000,"size":5000,"source":"terrarium-13","stamp":"2026-12-30","layout":"osm","heights":[1300,1304],"buildings":[],"water":[]}
```
中心 WGS84 微度整数，东经 72–136、北纬 3–55 的浏览矩形，非行政边界。size 必须等于 size_m，500/1000/2000/5000 米对应 17/33/65/129 阶方阵，西北起行优先、向东向南，整数米 [-11000,9000]。新增 5000 米的机群 12×12。layout 为 osm（初始道路简化自 OSM）、model（演练道路）或 empty（自行建设）。buildings 最多 900 个 [西,北,东,南,高度米,有高度标签0或1] 包络，water 最多 1000 个 [x,y,u,v,示意宽度米]，水平坐标沿用 0..1000。stamp 为采集日期，非地物更新日期。保留旧版无 geo 的解释。

## W13 · 自动选区

请求可附整数 uavs（1–144）。未提供时沿用边长对应机数。故障机号不得大于实际机数。示例片段为 {"size_m":1000,"users":87,"fixed_pct":35,"uavs":7,"seed":2026,"events":[{"kind":"outage","at":180,"uav":7}]}。

自动区域 geo 另带 context，记录来自 OpenFreeMap 的道路、建筑外轮廓、面状水域、植被及数据版本。几何为归一化千分坐标。街道图只服务人员移动，layout 为 field 时图中边为模拟步行路径，禁止画成道路。自动场景的 lots 只指定人口源和安置点，不生成住宅。原 W12 请求不带 context 时仍按旧模型计算。

## W14 · 精细轮廓与图层

W13 的 context.outlines、green、lakes 允许 0 到 1000 的有限小数坐标。可选的 context.detail 按建筑下标字符串索引，每项为 [底高米, 内环1, 内环2, …]。底高为非负整数且小于高度，省略时为 0。内环与外环共用坐标系与总量上限 170000 个数值，每栋最多 256 个内环。context.custom 为 true 表示本地建筑，context.capped 为 true 表示自动选取受限。道路与遮挡包络保持整数。影像、访问凭据、文件名及原始 GeoJSON 属性不写入请求。旧版读取器不识别精细坐标和新字段，复算新快照请使用 W14 或更新版本。
