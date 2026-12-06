# 规则 02 · 代码结构与数据边界

适用：改 `web/` 下的视图、引擎、规则、导入逻辑时。README「设计约束（不要破）」是上位文档，这里只列落地要点。

## 架构

- **无后端、无框架、无构建**：双击 `web/index.html` 可用，断网可看；不引入 npm 依赖、不写构建步骤。
- **脚本按顺序加载**（`web/index.html`）：`data.js → schema → ingest → … → views/*`；新视图要同时登记到 `app2.js` 的 `VIEWS` 和脚本列表。
- **全局命名空间**：`window.DATA`（台账数据）、`window.SZUI`（组件）、`window.SZ…`（各视图）；不要用 ESM `import`（file:// 下不可用）。
- **样式分三层**：`v2.css`（结构/布局，尽量不动）→ `audit.css`（审班页）→ `theme.css`（视觉覆盖，加载最后）。新样式加到 `theme.css` 末尾分区，不要散落。

## 数据

- `data/**` 全部 gitignore；原始工作簿在 `data/raw/`，构建产物是 `data/build/data.js`（`tools/make_datajs.cjs` 生成）。
- 数据不出本机：解析与计算都在浏览器；云端快照只进使用者自己的 Cloudflare KV。
- 台账只覆盖本单位 123 人；审班表里其他分部机组 `inLedger:false` 属正常，不是导入错误。

## 规则与判定

- **规则只有一份**：事实与阈值在 `web/assets/engine.js`（算）、`web/assets/rules.js`（判）；视图里出现 `120/210/45` 这类数字就是 bug。
- 每条预警必须可解释：条款号 + 算式 + 建议动作。
- 手册（R08-28）是权威；存疑条款按更严一侧实现并标「待确认」。

## 命名与版本

- 视图文件 `web/assets/views/<page>.js`，函数 `render(root, params)`；共享组件进 `web/assets/ui.js`。
- 改静态资源后同步 bump `web/index.html` 里的 `?v=YYYYMMDDx`（CSS 与 JS 各自），否则用户强刷才生效。
