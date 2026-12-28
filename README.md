# 弈仙复盘

React + TypeScript 单局浏览器。当前是固定的 10 局样本，合计 193 轮，没有跨局聚合。

## 本地运行

需要 Node.js 24.12+。仓库中已附上本次复盘数据和中文名称，运行页面无需在线请求 Hugging Face。

```sh
npm ci
npm run dev
npm test
npm run build
```

构建完成可直接打开 `dist/index.html`。如有插图，请将 `dist/art/` 和页面放在一起。

## 如何看一局

- 选择对局后，默认显示最后一轮。点命元或修为曲线、轮次编号或左右箭头切换。绿色表示主视角胜，红色表示负。
- 「对战阵容」按出牌位置显示双方牌组，星号表示等级。悬停卡牌可查 ID。
- 「仙命与机缘」保留双方的候选项和选中值。「双方属性」显示当轮数值与牌库计数。
- 「原始数据」按整局或当前轮展开全部字段，也可搜字段名、路径和值。可试 `winerId`、`xianMoData` 或 `roundStats[11].p1`。数组索引从 0 开始。「导出 JSON」始终导出整局原文。

## 数据范围

[sharpobject/yxp_replays 数据集说明](https://huggingface.co/datasets/sharpobject/yxp_replays)介绍了归档和视角的关系。
[固定版本的归档目录](https://huggingface.co/datasets/sharpobject/yxp_replays/tree/a61a8231738f96a0569da0e735ef9cfcd12b400a/archives/35)中，末两个分桶是 35429000 与 35428000。
`npm run data` 按 [data/source.json](data/source.json) 重新下载这两个分桶并验证 SHA-256，复现这份快照。它不会自动追踪后续发布。

1. 本机游戏配置 `Season_11` 对应百家之道，复盘的机制字段为 `seasonMec = 10`。两种编号含义不同。
2. 只取该机制。按 `beginTs` 降序，同毫秒按 `codeId` 降序，每个对局码计一局。样本北京时间为 2026-12-25 18:46:03 至 18:50:10。排名和模式都没有作为筛选条件。
3. 这 10 局恰好都是 `gameMode = 3`，每局只收录第一名的 `p0` 视角。每轮有双方快照，所有 `log` 均为空。无法据此还原全桌八人的完整过程或逐次出手日志。匿名 UID 只在本局内使用。
4. `data.uid` 与双方的 `publicData.uid` 对齐，避免把 `p1` 固定当主视角。胜者读取源字段 `winerId`。曲线使用主视角的 `publicData.life` 与 `exp`。已解锁牌位中的 0 表示普通攻击。

## 名称与插图

[data/names.json](data/names.json) 是本机游戏 Build 27685464 的静态名称表，依据 Localization、CharacterConfig、CardConfig、TalentConfig 和 XianMoNpcConfig 整理。卡牌编号的万位与十万位通常表示升级阶段。梦牌和澄心剑胚的这两位表示境界，另取 `fixedLevels`。部分策略选项没有对应的策略名称，保留为 `#ID`。

本地可选插图来自 yxponent 图册与 yxp_wiki 头像，不提交到 Git。可用以下命令在启动或构建前复制到本地。参数依次为含 cards.json 的图册目录和含数字 ID 头像的目录。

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
