# 弈仙牌入门助手

[弈仙牌入门助手](https://0w0k.github.io/yxprank/) · [更新记录](https://github.com/0w0k/yxprank/actions/workflows/pages.yml)

React + TypeScript 角色分析页。覆盖机制 10 百家之道整个正式赛季，只使用天梯第一名视角。单局复盘组件保留在仓库中，线上页面不加载原始复盘。

## 局内 MOD

[安装包和版本说明](https://github.com/0w0k/yxprank/releases) · [MOD 源码与构建](mod/) · [侧栏和评分算法](src/mod/)

在弈仙牌 MOD 管理器中导入 Release 附件 `com.yx.helper-<版本>.zip`，启用「弈仙牌入门助手 · yxprank」。如果安装过测试包 `local.yxp.rank`，请先停用旧包。需要 Windows x64、.NET 8 桌面运行时和 WebView2。首次使用请阅读管理器的原生代码提示。

侧栏按本局角色、副职业、百家之道和轮次显示历史样本，提供留换牌和突破参考。MOD 只读取本局信息，不代替玩家操作。安装包内置构建时的统计快照，网页的每日更新不会自动改动已安装的 MOD。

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

- 角色分析默认打开主视角最多的角色。左侧显示每轮突破、百家之道和道韵的发生比例，以及平均换牌次数。点选轮次查看境界分布、仙命、机缘、上场牌及战果。每轮以该角色到达该轮的视角为分母，百家选项的选择率单独以提供次数为分母。道韵选择率用选中次数除以实际提供次数，按同一轮的最后一份候选去重。列表优先展示至少提供过 10 次的牌，组内按选择率排序。逐轮 CSV 包含当前角色所有轮次的明细。
- 平均换牌为估算值。每局按[换牌机制](https://wiki.biligame.com/yxp/换牌机制)计算 `max(0, min(上轮剩余, 上轮上限) + 本轮自然补充 - 本轮剩余)`。首轮结转为 0，第 1、10、15、20 轮起分别补充 3、4、5、6 次。复盘只记录余额，奖励可能导致低估，其他消耗可能导致高估。缺少必要字段的视角跳过，换牌 0 次的视角照常计入。跨版本以估算次数之和除以有效视角数之和。
- 百家之道、狻猊和道韵按选择记录的 `id` 归轮，来访按 `npcDisplayDatas[].round`。仙命选择的 `id` 指境界，按该境界选择第一次出现的轮次统计。突破按境界变化计算，同轮连破在事件比例里只计一次，详情列出跨过的每个境界。
- 本轮新增仙命指相对上一轮新出现的持有项。单局选牌按选项组或选择值变化显示。没有操作时间戳的事件只能定位到首次可见的快照，同轮内不推断先后顺序。

## 角色分析

在「选择你的角色」旁切换角色，查看全赛季的持有仙命、百家之道策略与上场牌。各版本先合并分子和分母，再计算比例。总览导出全赛季的全角色 CSV，详情导出当前角色的逐轮数据或三类明细。CSV 比率用 0 至 1 的小数保存。

详情页支持按百家之道和副职业交叉筛选。策略可按名称、修道者或 ID 搜索。副职业取复盘根记录的 `data.career`，0 对应无副职业。策略须在对应候选列表中且实际选中，同局重复选择只算一局。筛选保留命中对局的全部轮次，包括选择前的轮次。命中数、各页签、卡组和 CSV 使用同一批对局。页脚分别显示全赛季复盘日期范围、网页最后构建时间（北京时间）和全角色统计口径。构建时间由 Vite 打包时写入，刷新页面不会改变。

悬停或用键盘聚焦图片可查看当前资料的效果。头像显示初始仙命，合并卡牌显示各等级或境界的效果，卡组选择「区分等级」后显示对应卡牌的实际等级。历史版本的数值可能不同。

[Hugging Face 归档](https://huggingface.co/datasets/sharpobject/yxp_replays)中只读取 `_p0.json` 且 `data.battleRank === 0`、`seasonMec === 10`、`gameMode === 3` 的天梯第一名记录。汇总该机制下从 1.8.2 起的所有正式赛版本，所有统计均排除季前赛 1.8.0 和 1.8.1，保留 `beginRankScore > 4500`，排除其他模式和模式未知的对局。排除空记录或无法逐轮核对主视角身份的样本，同一对局码及 UID 去重。每个视角保留输掉的轮次。结果描述第一名样本，不能代表全服胜率。

- 持有仙命来自每轮 `publicData.talents`，按原始 ID 统计。新增指首轮没有、该视角最后一轮仍持有。详情包括初始仙命。
- 百家之道按轮次取 `privateData.xianMoData.strategies` 的最后记录。跳过后触发狻猊时，另从 `suanNiSelectionData` 还原原始候选及跳过结果。两个面板分别计算选中和提供次数，每局同一轮的百家事件仅计一次。选择率按选中次数除以提供次数，覆盖率按选中过的视角除以筛选后的角色视角总数。跳过选项按修道者区分。
- 上场牌只取 `privateData.usedCards` 的已解锁位置，按基础 ID 合并等级。同一轮重复上场只增加张次。详情保留普通攻击。末轮以该视角最后一轮为准。轮胜率按出现的对战轮次计算。
- 完整卡组保留已解锁牌位、重复牌和普通攻击，默认按牌序合并同牌等级。可选择「区分等级」保留原始 ID，或「忽略牌序」合并相同组成。卡组占比按到达当轮的全部第一名视角计算。搜索不会改变分母。「卡组 CSV」导出本轮所有匹配的卡组。

### 手牌统计

「逐轮事件」在平均换牌右侧显示平均手牌张数。「手牌统计」可点选轮次、按牌名或 ID 搜索并排序。手牌 CSV 导出当前角色和筛选条件下的全轮汇总及每轮明细。

- 平均手牌取主视角 `privateData.handCards` 总张数除以有手牌记录的对战轮数。重复牌按张计，空数组计 0 张，缺失记录跳过。跨轮、跨版本合计按有效轮数加权。
- 在手率统计有该牌的手牌记录比例，合并同牌不同等级，每轮最多计一次。「仅在手」进一步排除当轮已上阵同种牌的记录。上场率以所选范围内全部对战轮数为分母。
- 下轮上场率以「仅在手」且该局还有下一轮的记录为分母，统计下一轮阵容中出现该牌的比例。复盘不能确认是否为同一张实体牌或是否出于针对对手的意图。

## 自动更新

`data/samples/<角色 ID>.bin` 按角色保存压缩后的副职业、策略、道韵、手牌和逐轮字段，省略 UID、玩家名与对局码。前端聚合结果通过测试逐版本、逐角色与 Python 生成的总表、逐轮表核对。`npm run build -- --mode pages` 为每个角色生成独立的压缩文件，按格式版本和数据快照区分路径。默认 `npm run build` 保留可离线打开的单文件构建。

[Pages 工作流](.github/workflows/pages.yml) 在 main 推送、手动运行和每日北京时间 06:17 触发。10:47 再检查当天是否已有成功的定时运行，若没有则补跑。GitHub 调度和排队可能延迟。每次构建都先查询 Hugging Face，数据提交和处理代码完全相同才复用聚合快照，否则按归档校验值复用精简数据并重新汇总。发布前再次核对 main 和数据集提交，检查失败保留上次部署。每日生成的数据只发布到 Pages，不写入 Git 历史。

每次运行固定 Hugging Face 提交，按分桶号从新到旧扫描，跨越目录边界。从命中机制 10 的分桶继续往前，直到连续 16 个分桶都没有该正式赛季天梯第一名记录，并确认出现季前赛或更早赛季的天梯第一名记录。交界分桶内按每局版本判断。此边界依赖赛季按时间排列。每个下载的归档按 LFS SHA-256 验证，缓存只复用校验值相同的精简结果。首次运行需下载约 20 GB 归档。CI 用 --discard-archives 逐批清理新下载的原始归档。单局取最新两个分桶中按开始时间倒序的十个不同对局，数量不足时再向前查找，限天梯第一名，不限开局分。

本地更新需要 Python 3.11、curl 和 Node.js 24.12+，在仓库根目录执行以下命令。需要复现某次数据时，给 `scripts/refresh.py` 加上 `--revision` 和 [analysis.json](data/analysis.json) 中的完整提交 SHA。

```powershell
uv venv .cache/venv --python 3.11
uv pip install --python .cache/venv/Scripts/python.exe -r scripts/requirements.txt
.cache/venv/Scripts/python.exe scripts/test_analysis.py
.cache/venv/Scripts/python.exe scripts/refresh.py
npm test
npm run build
```

## 如何看一局

- 选择对局后，默认显示第 1 轮。点事件、命元或修为曲线、轮次编号或左右箭头切换。绿色表示主视角胜，红色表示负。
- 「对战阵容」按出牌位置显示双方牌组，星号表示等级。悬停卡牌可查 ID。
- 「仙命与机缘」保留双方的候选项和选中值。「双方属性」显示当轮数值与牌库计数。
- 「原始数据」按整局或当前轮展开全部字段，也可搜字段名、路径和值。可试 `winerId`、`xianMoData` 或 `roundStats[11].p1`。数组索引从 0 开始。「导出 JSON」始终导出整局原文。

## 单局复盘的数据范围

当前十局存放在 [recent.json](data/recent.json)。主视角按 `data.uid` 对齐双方 `publicData.uid`，胜者读取 `winerId`。已解锁牌位中的 0 表示普通攻击。单局检查保留原始 JSON。

`data/replays/` 和 `data/source.json` 是单局解析回归测试使用的固定样本。`npm run data` 只复现此测试样本。

## 名称与插图

Pages 每次构建都会从[弈仙牌 Wiki](https://sharpobject.github.io/yxp_wiki/zh/) 的[源码](https://github.com/sharpobject/yxp_wiki)稀疏检出中文图鉴和相关图片，即使复盘数据命中缓存也会执行。卡牌按各级 ID、仙命按配置 ID 和境界、百家之道按轮次页的 `configId` 关联。角色仙命另校验图标编号和名称。生成的纯文本和 WebP 随站点发布，未匹配的条目保留本地配置。页脚统计口径显示 Wiki 提交号。构建中若复盘源变化会重算一次，发布前仍有变化则停止发布。

本地可选同步，需已安装 Git 和下文所用的 Python 数据依赖。生成结果位于 `.cache/wiki.json` 和 `public/wiki/`，不修改仓库内的游戏配置。

```sh
python -m pip install -r scripts/requirements.txt -r scripts/wiki-requirements.txt
python scripts/sync_wiki.py
npm run build
```

[data/names.json](data/names.json) 是本机游戏 Build 27685464 的静态名称表，依据 Localization、CharacterConfig、CardConfig、TalentConfig 和 XianMoNpcConfig 整理。卡牌编号的万位与十万位通常表示升级阶段。梦牌和澄心剑胚的这两位表示境界，另取 `fixedLevels`。部分策略选项没有对应的策略名称，保留为 `#ID`。

站点所需的游戏图片及映射保存在 `public/art/`。新增的本地素材默认由 Git 忽略。启动或构建前可用邻近的 yxponent 项目提供的 UnityPy 环境和 `catalog.py` 从本机游戏导出，仅读取安装目录。

```powershell
../yxponent/.venv/Scripts/python.exe scripts/icons.py E:/steam/steamapps/common/YiXianPai ../yxponent/tools/extractor
../yxponent/.venv/Scripts/python.exe scripts/effects.py E:/steam/steamapps/common/YiXianPai ../yxponent/tools/extractor
```

仙命、修道者和百家之道按配置匹配。无专属图的策略使用相关卡牌、命途图标或修道者头像。部分卡使用同系牌或合成材料插图。悬停可查看替代来源。只有卡牌图册和角色头像时也可以使用旧的导入路径。

```sh
npm run art -- <atlas-directory> <avatar-directory>
```

部分梦牌和极牌使用配置关联的同系插图，悬停可辨识。无图时显示中文名。插图与名称用于辨识，导出的复盘保持原样。

## 代码审阅

从 [刷新入口](scripts/refresh.py)、[视角与卡位解析](src/replay.ts)、[逐轮聚合](scripts/timeline.py) 和 [卡组对账测试](tests/boards.test.ts) 开始。可用 `git log --oneline` 查看独立的数据和代码提交。
