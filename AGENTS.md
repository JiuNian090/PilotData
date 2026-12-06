# AGENTS.md

深圳飞行五分部「飞行员资质台账」。纯前端静态站（无后端、无框架、无构建），双击 `web/index.html` 即用。

本文件是 DSH 每个会话自动加载的入口；**规则正文在 `.agents/rules/`，按任务读取对应一篇**，不要凭记忆猜。

## 1. 按任务读规则

| 任务 | 先读 |
|---|---|
| 改页面、组件、样式、排版、文案 | `.agents/rules/01-ui-design.md` |
| 改视图/引擎/规则/导入逻辑 | `.agents/rules/02-code-structure.md` |
| 交付前验证、截图、跑回归 | `.agents/rules/03-workflow-verify.md` |
| 产生截图/脚本/导出/测试数据 | `.agents/rules/04-temp-files.md` |
| 想用某个技能、或不确定用哪个 | `.agents/rules/05-skills.md` |

配套文档：`docs/UI-文案规范.md`（文案硬约束）、`docs/架构-v2-确认.md`（架构与判定口径）、`docs/开发约定-临时产物.md`（清理细则）、`README.md` 的「设计约束（不要破）」。

## 2. 硬约束（违反即回退）

1. 无后端、无框架、无构建；不引入 npm 依赖；不使用 ESM `import`（file:// 不可用）。
2. 数据不出本机；`data/**` 与 `*.xlsx` 不入库。
3. 规则只有一份：阈值在 `web/assets/engine.js`，判定在 `web/assets/rules.js`，视图里不写魔法数字。
4. 设计 token 只用 `theme.css` 里那套（主色 `#1B4E8F`、侧栏 `#2F3E53`、`--head-h:72px`、`--r:8px`）；不新增色值。
5. 禁止渐变/发光/装饰竖条/英文小标/重复计数（详见规则 01）。
6. 临时产物只进 `.tmp/`，任务结束删除；不写进 `data/`、`docs/`、仓库根。
7. 改静态资源后 bump `web/index.html` 的 `?v=` 版本号。

## 3. 技能

技能在 `.dsh/skills/`（本机，已 gitignore，不入库）：`frontend-design`、`ui-ux-pro-max`、`impeccable`、`web-design-guidelines`，另有内置的 `dsh-doc`、`office*`、`ego-browser`、`reverse-engineer-anything`。调用时机与组合套路见 `.agents/rules/05-skills.md`。

## 4. 目录

```
web/            发布物（index.html + assets/）
tools/          构建、回归、导入脚本
data/raw        原始工作簿（本地）
data/build      data.js（本地）
docs/           设计与实现文档、文案规范
.agents/rules/  本套规则（入库）
.dsh/skills/    技能（本机，不入库）
.tmp/           临时产物（不入库，用完即删）
```

交付前按 `.agents/rules/03-workflow-verify.md` 的自查清单走一遍。
