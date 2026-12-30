# 弈仙复盘

React + TypeScript 复盘浏览器。单局复盘保留最近 10 局，角色分析使用独立的三个版本聚合数据。

## 本地运行

需要 Node.js 24.12+。仓库中已附上本次复盘数据和中文名称，运行页面无需在线请求 Hugging Face。

```sh
npm ci
npm run dev
npm test
npm run build
```

构建完成可直接打开 `dist/index.html`。如有插图，请将 `dist/art/` 和页面放在一起。

## 逐轮事件

- 单局复盘从第 1 轮开始。点选一行联动双方阵容、仙命与机缘、属性和原始 JSON。命元显示该轮 `lastRoundData.life` 和 `life`。对手只在相遇时可见，因此保留对手截至该轮的累计选择。
- [角色分析](http://127.0.0.1:5193/#analysis) 默认打开主视角最多的角色。左侧显示每轮突破、百家之道和道韵的发生比例。点选轮次查看境界分布、仙命、机缘、上场牌及战果。每轮以该角色到达该轮的视角为分母，百家选项的选择率单独以提供次数为分母。切换版本会重新汇总计数。逐轮 CSV 包含当前角色所有轮次的明细。
- 百家之道、狻猊和道韵按选择记录的 `id` 归轮，来访按 `npcDisplayDatas[].round`。仙命选择的 `id` 指境界，按该境界选择第一次出现的轮次统计。突破按境界变化计算，同轮连破在事件比例里只计一次，详情列出跨过的每个境界。
- 本轮新增仙命指相对上一轮新出现的持有项。单局选牌按选项组或选择值变化显示。没有操作时间戳的事件只能定位到首次可见的快照，同轮内不推断先后顺序。

## 角色分析

打开页面顶部「角色分析」或使用 `/#analysis`。点击角色可查全部持有仙命、百家之道策略与上场牌。三版本合计下的「版本对比」同时显示分子和分母。总览导出当前版本范围的全角色 CSV，详情只导出当前角色的三类明细。CSV 比率用 0 至 1 的小数保存。

按[聚合快照的归档目录](https://huggingface.co/datasets/sharpobject/yxp_replays/tree/fb4ef654d435b8015a63eae74dc1a792c844c762/archives/35)，从 35090000 分桶扫描至 35431000，共 341 个已发布归档。只读取 `_p0.json` 且 `data.battleRank === 0` 的第一名记录。取机制 10 中按数字比较最高的三个版本。保留 `beginRankScore > 4500`，包含切磋、练习和天梯。

| 版本 | 分数达标的第一名文件 | 有效第一名视角 | 对战轮次 |
|---|---:|---:|---:|
| 1.8.10 | 18,199 | 17,107 | 316,854 |
| 1.8.11 | 16,340 | 16,321 | 304,116 |
| 1.8.12 | 1,762 | 1,762 | 32,911 |
| 合计 | 36,301 | 35,190 | 653,881 |

排除 599 份空记录和 512 份不能逐轮确认主视角 UID 与角色的记录。每局只统计第一名玩家自己的牌和选择，保留其输掉的轮次，轮胜率不能代表全服胜率。

- 持有仙命来自每轮 `publicData.talents`，按原始 ID 统计。新增指首轮没有、该视角最后一轮仍持有。详情包括初始仙命。
- 百家之道来自 `privateData.xianMoData.strategies`，同一选择轮取最后一条记录。选择率按选中次数除以提供次数，覆盖率按选中过的视角除以角色视角总数。没有策略名称的特殊项保留原始编号，旁列对应 NPC 名称。
- 上场牌只取 `privateData.usedCards` 的已解锁位置，按基础 ID 合并等级。同一轮重复上场只增加张次。详情保留普通攻击。末轮以该视角最后一轮为准。轮胜率按出现的对战轮次计算。
- 完整卡组保留已解锁牌位、重复牌和普通攻击，默认按牌序合并同牌等级。可选择「区分等级」保留原始 ID，或「忽略牌序」合并相同组成。卡组占比按到达当轮的全部第一名视角计算。搜索不会改变分母。「卡组 CSV」导出本轮所有匹配的卡组。

### 复现聚合

页面直接使用 [聚合结果](data/analysis.json)、[逐轮计数](data/timeline.json) 和 [按角色压缩的卡组](data/boards.json)。重新生成时需要 Python 3.11 和 curl，约 2.16 GB 归档与约 25 MB 中间数据保存在 Git 忽略的 `.cache/`。下列命令在仓库根目录运行。

```powershell
uv venv .cache/venv --python 3.11
uv pip install --python .cache/venv/Scripts/python.exe -r scripts/requirements.txt
.cache/venv/Scripts/python.exe scripts/download.py
.cache/venv/Scripts/python.exe scripts/extract.py
.cache/venv/Scripts/python.exe scripts/analysis.py
.cache/venv/Scripts/python.exe scripts/timeline.py
.cache/venv/Scripts/python.exe scripts/test_analysis.py
npm test
npm run build
```

提取时按数据版本、赛季机制和分数阈值复用中间文件。修改提取逻辑后应使用新的缓存目录。只修改统计逻辑可从 `scripts/analysis.py` 开始。复核本次变更可用 `git diff feat/replay-viewer...HEAD -- scripts src tests README.md`。

## 如何看一局

- 选择对局后，默认显示第 1 轮。点事件、命元或修为曲线、轮次编号或左右箭头切换。绿色表示主视角胜，红色表示负。
- 「对战阵容」按出牌位置显示双方牌组，星号表示等级。悬停卡牌可查 ID。
- 「仙命与机缘」保留双方的候选项和选中值。「双方属性」显示当轮数值与牌库计数。
- 「原始数据」按整局或当前轮展开全部字段，也可搜字段名、路径和值。可试 `winerId`、`xianMoData` 或 `roundStats[11].p1`。数组索引从 0 开始。「导出 JSON」始终导出整局原文。

## 单局复盘的数据范围

[sharpobject/yxp_replays 数据集说明](https://huggingface.co/datasets/sharpobject/yxp_replays)介绍了归档和视角的关系。
[固定版本的归档目录](https://huggingface.co/datasets/sharpobject/yxp_replays/tree/a61a8231738f96a0569da0e735ef9cfcd12b400a/archives/35)中，末两个分桶是 35429000 与 35428000。
`npm run data` 按 [data/source.json](data/source.json) 重新下载这两个分桶并验证 SHA-256，复现这份快照。它不会自动追踪后续发布。

1. 本机游戏配置 `Season_11` 对应百家之道，复盘的机制字段为 `seasonMec = 10`。两种编号含义不同。
2. 只取该机制的第一名视角。按 `beginTs` 降序，同毫秒按 `codeId` 降序，每个对局码计一局。样本北京时间为 2026-12-25 18:46:03 至 18:50:10。单局浏览保留原来的十局，不限制分数或模式。
3. 这 10 局恰好都是 `gameMode = 3`，每局只收录第一名的 `p0` 视角。每轮有双方快照，所有 `log` 均为空。无法据此还原全桌八人的完整过程或逐次出手日志。匿名 UID 只在本局内使用。
4. `data.uid` 与双方的 `publicData.uid` 对齐，避免把 `p1` 固定当主视角。胜者读取源字段 `winerId`。曲线使用主视角的 `publicData.life` 与 `exp`。已解锁牌位中的 0 表示普通攻击。

## 名称与插图

[data/names.json](data/names.json) 是本机游戏 Build 27685464 的静态名称表，依据 Localization、CharacterConfig、CardConfig、TalentConfig 和 XianMoNpcConfig 整理。卡牌编号的万位与十万位通常表示升级阶段。梦牌和澄心剑胚的这两位表示境界，另取 `fixedLevels`。部分策略选项没有对应的策略名称，保留为 `#ID`。

原图和映射存放于 Git 忽略的 `public/art/`。启动或构建前可用邻近的 yxponent 项目提供的 UnityPy 环境和 `catalog.py` 从本机游戏导出，仅读取安装目录。

```powershell
../yxponent/.venv/Scripts/python.exe scripts/icons.py E:/steam/steamapps/common/YiXianPai ../yxponent/tools/extractor
```

仙命、修道者和百家之道按配置匹配。无专属图的策略使用相关卡牌、命途图标或修道者头像。部分卡使用同系牌或合成材料插图。悬停可查看替代来源。只有卡牌图册和角色头像时也可以使用旧的导入路径。

```sh
npm run art -- <atlas-directory> <avatar-directory>
```

部分梦牌和极牌使用配置关联的同系插图，悬停可辨识。无图时显示中文名。插图与名称用于辨识，导出的复盘保持原样。

## 代码审阅

```sh
git log --oneline main..HEAD
git diff main...HEAD -- scripts src tests index.html data/source.json
```

从 [提取脚本](scripts/snapshot.ts)、[视角与卡位解析](src/replay.ts) 和 [样本测试](tests/replay.test.ts) 开始。原始 JSON 独立提交，便于单独查阅。
