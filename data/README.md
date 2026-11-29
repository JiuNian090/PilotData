# data/ — 全部人员数据（已被 .gitignore 整体忽略）

这个目录**永远不会进入 Git**，也不应该上传到 GitHub。仓库里只保留它的存在与用途说明（本文件）。

## 目录分工

| 子目录 | 放什么 | 谁生成 | 进 Git |
|---|---|---|---|
| `raw/` | 原始输入表：`人员资质总表.xlsx`、`数据补录表.xlsx`、导出的 `深圳飞行分部.xlsx` | 人工 / 金山文档导出 | 否 |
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

`git clone` 之后 `data/` 是空的（只剩本文件），页面会显示“数据文件缺失”的提示。此时：

1. 把 `人员资质总表.xlsx` 之类放到 `data/raw/`；
2. 在仓库根目录执行 `powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1`（联网拉云端）或 `-Local -Xlsx <路径>`；
3. 打开 `web/index.html`。

## 已并入主表的字段

人员数据以 `data/raw/人员资质总表.xlsx` 为准；`数据补录表.xlsx` 是给全员补字段用的下发模板，由 `tools/make-collect.js` 重新生成。
