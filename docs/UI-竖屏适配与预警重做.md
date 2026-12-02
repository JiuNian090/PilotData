# 竖屏适配与预警中心重做（2026-12-05）

> 起因：用户第 33 轮提出 7 条 —— 导入信息下移、竖屏表格转卡片 + 双击回顶、表头遮挡、预警页改板块、数据页未适配竖屏、拟升级/左座详情为空、别用固定表格容器。
> 全程只改前端（`web/`），数据仍只来自本机导入；WPS 云端表未触碰。

## 一、改了什么

| # | 需求 | 做法 | 落地位置 |
|---|---|---|---|
| 1 | 导入信息别在顶栏 | 顶栏只留标题 + 投屏；数据源 / 数据更新时间 / 在册人数移到侧栏与抽屉底部 | `web/assets/app2.js`（`footInfo()`）、`v2.css`（`.foot .fi`） |
| 2 | 竖屏表格→卡片；双击标题回顶 | `U.adaptTables()` 在竖屏把 `.tblwrap > table.tbl` 转成 `.mcard`（行 onclick 直接搬过去），横屏还原；标题双击 `scrollTo(0,0)` | `web/assets/ui.js`、`app2.js`（`route()` 末尾、resize、orientationchange） |
| 3 | 表头遮挡数据 | 表头 sticky 的 `top` 改为 `var(--top-h)`（顶栏实际高度，渲染时写入根节点），并去掉表格内部固定高度 | `v2.css`、`app2.js` |
| 4 | 预警页大改 | 四张板块卡（红/橙/黄/灰），横屏表格、竖屏卡片；顶部两级快筛（级别带计数 + 类别）；筛选写 hash 可复现；CSV 导出当前筛选 | `web/assets/views/alerts.js`（重写，368 行） |
| 5 | 数据页未适配竖屏 | 规则表改 `.tblwrap` 以复用卡片化；筛选条换行、`cnt` 独占一行；`.grid` 竖屏单列 | `app2.js`、`v2.css` |
| 6 | 拟升级/左座详情为空 | 根因：`U.openDrawer()` 读的是 `sections`，`promotion.js` 传的是 `secs`，所以只出标题不出内容 | `web/assets/views/promotion.js` |
| 7 | 别用固定表格容器 | `.tblwrap{max-height:none;overflow:visible}`（窄屏才 `overflow-x:auto`）；数据页规则表的 520px 内滚动去掉 | `v2.css`、`app2.js` |

## 二、竖屏卡片怎么生成

`adaptTables(scope)`：
1. 遍历 `scope` 内所有 `.tblwrap`，取其 `table.tbl`；
2. 非竖屏 → 删除旧 `.mcards`、恢复表格；
3. 竖屏 → 读 `thead` 文本作字段名，逐行生成 `.mcard`（首列作标题，其余「字段名 + 值」逐行，空值与 `—` 跳过）；
4. 行上的 `onclick` 直接复制给卡片，点击行为不变；
5. 生成后给表格容器加 `.tblhide`（`display:none`）。

触发点：`route()` 渲染后、`resize`、`matchMedia("(orientation: portrait)")` 变化（切屏会整页重渲染）。

## 三、预警中心结构

```
[级别胶囊] 全部 331 · 红 35 · 橙 60 · 黄 10 · 灰 226
[类别胶囊] 全部 · 训练进阶 · 资质有效期 · 检查考核 · 风险管控 · 数据质量
[搜索框] [班组下拉]            命中 N 条 / 共 331 条   [导出 CSV]

● 红色 · 逾期或 30 天内   35 条   逾期未完成或 30 天内到期，先处理这些。
  姓名 | 班组 | 阶段 | 事项 | 条款 | 到期 | 剩余天数 | 动作摘要     （横屏）
  ┌ 姓名 班组 阶段
  │ 事项
  │ 条款 chip            剩余天数 chip                          （竖屏）
```

- 级别/类别计数按「其他维度」联动（`matches(a, st, skip)`）；
- hash 形如 `#/alerts?level=red&kind=training&q=张&unit=吴成`，刷新/分享可复现；
- 切屏监听只保留一份（`boundMq/boundHandler` 先移除再挂）。

## 四、验证

- `node --check web/assets/views/alerts.js`（及 ui/app2/promotion）全部通过。
- 浏览器（ego-browser，Chromium）：
  - 竖屏 390×844 逐页扫描 12 个页面：`docW == clientW == 390`（无横向溢出）、控制台 0 错误；
  - 人名册 123 卡 / 资质 123 卡 / 健康 102 卡 / 队伍 18 卡 / 副驾 74 卡 / 机长 40 卡 / 教员 18 卡 / 拟升级 16 卡 / 左座 3 卡 / 规则 60 卡；
  - 横屏 1600×950：表格恢复、`.mcard` 为 0、表头 sticky 顶部 = 顶栏高度（实测 80px），无遮挡；
  - 双击标题：`scrollY 1200 → 0`；
  - 预警页：横屏 4 板块 4 表 331 行、竖屏 331 卡；`#/alerts?level=red&kind=training` 命中 21 条；
  - 拟升级抽屉：基本信息 / 拟升级 / 左座 / 预警 四段齐全。

## 五、已知取舍

1. 竖屏卡片把每行都摊开，资质矩阵这类 9 列数据会较长（一屏约 1 人）；靠筛选收敛。
2. 预警表格「事项 / 动作摘要」超长时单行省略，全文在 `title` 与抽屉里。
3. 手机横屏预警表仍横向滚动（8 列可读性优先）。
4. 卡片模式不支持表头排序（排序仍是横屏表格的交互）。

## 六、回归命令

```powershell
node --check web\assets\views\alerts.js
node --check web\assets\ui.js
node --check web\assets\app2.js
# 浏览器：双击 web\index.html，切到竖屏 / 横屏各看一遍
```
