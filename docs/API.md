# 数据契约　swarmmind.world/1

## 本地服务

客户端发送 UTF-8 application/json。仅允许本机 Host，入站请求体上限 2,000,000 字节。没有账户、远程访问或数据库。不要把开发服务暴露到局域网。

| 方法与路径 | 请求 | 成功响应 |
|---|---|---|
| GET / | 空 | 启动页，前端仅提供列入白名单的资源 |
| GET /api/v1/health | 空 | version、schema |
| POST /api/v1/world | 与 examples/base.json 相同的七字段对象 | 完整场景 |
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
