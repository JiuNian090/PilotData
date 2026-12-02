# data/ — 全部人员数据（已被 .gitignore 整体忽略）

这个目录**永远不会进入 Git**，也不应该上传到 GitHub。仓库里只保留它的存在与用途说明（本文件）。

## 目录分工

| 子目录 | 放什么 | 谁生成 | 进 Git |
|---|---|---|---|
| `local.json` | 本地配置：云端表链接 `{"cloudUrl": "..."}` | 手工复制 `local.example.json` 后填 | 否 |
| `raw/` | 原始输入表：从多维表格导出的整份工作簿（如 `深圳飞行五分部.xlsx`，48 张表） | 人工 / 云端导出 | 否 |
| `work/` | 中间产物：`dump.json`、`schema.json`、云端分页 `cloud/*.json`、本地模式解包的 `unz/` | `tools/更新台账.ps1` | 否 |
| `build/` | 前端唯一读取的成品 `data.js`（`window.DATA = {...}`） | `tools/gen.js` | 否 |

## 数据流入到页面

```
金山文档多维表格 ──pull-cloud.ps1──▶ data/work/cloud/*.json
                    └─build-dump.js─▶ data/work/dump.json
本地 xlsx ──parse.js──▶ data/work/unz + dump.json
data/work/dump.json ──gen.js──▶ data/build/data.js ──▶ web/index.html
```

## 换电脑 / 新克隆仓库

`git clone` 之后 `data/` 是空的（只剩本文件与 `local.example.json`），页面会显示引导页。此时：

1. 把 `local.example.json` 复制成 `local.json`，填上云端表链接（链接不写在代码里）；
2. 在仓库根目录执行 `powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1`（联网拉云端）或 `-Local -Xlsx <路径>`；
3. 打开 `web/index.html`。

## 页面读什么

网页有两条入口，算出来的结构相同：

1. **整份工作簿导入**（推荐、日常）：把导出的 `.xlsx` 拖进页面，浏览器内 `ingest.js` 校验 48 表 → `engine.js` 计算 → 存 `localStorage`，不经过 `data/`。
2. **data/build/data.js**：本机跑 `tools/更新台账.ps1` 生成的成品，`web/index.html` 同级引用；适合没网、或想把成品共享给同事。

原「人员资质总表」（一人一行 81 列的单表模式）已随 P2 一起移除：整份工作簿一次进，不再维护中间主表。旧实现留在 git 历史里。
