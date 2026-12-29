# 调研依据与复用清单

核对时间 2026-12-26。区分项目说明、公开论文、官方接口说明与本地证据。W01 没有移植其他无人机项目源码、数据或图形素材。

| 来源 | 决策与使用边界 |
|---|---|
| [应急管理部演习背景](https://www.mem.gov.cn/xw/yjglbgzdt/202105/t20210514_385153.shtml) | 提供应急通信应用动机，不能用大型空中平台覆盖数字为本仿真校准。 |
| [Zhou 等 2022](https://doi.org/10.1126/scirobotics.abm5954) 和 [EGO-Planner-v2](https://github.com/ZJU-FAST-Lab/EGO-Planner-v2) | 借鉴复杂环境和协作研究动机，未复现其机器人实验。 |
| [UAV Swarm Network Simulator 论文版](https://github.com/pabloramesc/uav-swarm-sim/releases/tag/thesis-2025) 与 [主分支](https://github.com/pabloramesc/uav-swarm-sim) | 论文提交版和持续维护的文档必须区分。参考仿真时钟与快照解耦。未来引入 EVSM 前记录版本、许可证及改动。 |
| [Fan 等预印本](https://arxiv.org/abs/2603.16141) | 为集中训练、分布执行提供后续阅读线索，本版没有训练结果。 |
| [Python WSGI](https://docs.python.org/3.12/library/wsgiref.html) | 用作本机开发和进程内验证，不能当作生产服务器。 |
| [MDN WebGL2](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext)、[整数乘法](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/imul)、[Canvas 像素输出](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/putImageData) | 浏览器接口依据。实际双端兼容性需通过测试确认。 |

运行时使用浏览器原生 API 和 Python 标准库，无第三方脚本下载。可选开发检查使用 Node、@napi-rs/canvas、Playwright 和 CI 运行器，不随发布包分发其二进制。第三方接入必须重新核验许可证、来源和版本。自有源码发布许可留待学生及学校确定。

## W03 核算依据　2026-12-28

| 依据 | 采用部分与项目自行设定的边界 |
|---|---|
| [ITU-R P.525-5 (11/2024)](https://www.itu.int/rec/R-REC-P.525-5-202411-I/en) | 自由空间基本传输损耗，按波长和距离计算。1 m 数值截断、建筑盒相交和 12 dB 余量属本项目假设。 |
| [NIST 玻尔兹曼常数](https://physics.nist.gov/cuu/Constants/Value/k.html) | 热噪声常数。温度、噪声系数、带宽和外部干扰均为实验变量或固定假设。 |
| [Tse 与 Viswanath，第 5 章式 5.105](https://web.stanford.edu/~dntse/papers/main.pdf#page=250) | 连续时间加性白高斯噪声信道的容量表达式。将外部干扰视作等效噪声、全网时分和公平分配均为项目推演。 |

不从实验演习、网络宣传或实物无人机规格推断本项目的覆盖半径。这些公式提供解析基准，不提供模型的实地有效性。MATLAB 脚本仅用基础数值运算，未复制其他仓库源码。

## W04 假设来源与复用边界　2026-12-28

控制规则及平方距离增益由本项目定义，推导见 MATHEMATICAL_MODELS.md。移动约束、邻居几何与业务预算沿用 W02、W03。控制信标的 6 dB 差、1.2 dB 保护余量和三帧九成门槛是可调整的试验假设。没有将其视作通信标准或设备数据。保留同门限对照，未移植其他项目的 EVSM、飞控或训练模型。W03 的 MATLAB 记录只核对无线模型。

## W07 学习与信道

[研究补充第 7 节](docs/灾区通信重建.md)列出 Q 学习、仰角视距和无线衰落的参考资料。信标门槛、剩余干扰、分组时限和奖励系数均为实验假设。实测模板与校准脚本见 examples/calibration-template.csv、ops/calibrate.py。模板未填入任何模拟测量。
