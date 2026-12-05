# 手册知识库（docs/kb）

把《飞行技术管理手册》CSN-FLT-02 **R08-28**（193 页，生效 2026-10-31）转成**可检索文本 + 结构化条款 + 规则表**，目的是让后续做预警规则、写"依据"、查条款时**不必再打开或逐页渲染 PDF**。

> 另有**审班子知识库**：[`audit/README.md`](audit/README.md) —— 把《飞行部三级审班管理规定（11月16日修订）》拆成 29 节条款 + 22 条可执行规则（A01–A22），供"审班提示"页面判定 55 岁、三人制、关注人员搭组、六时限等。发布副本是 `web/assets/audit-kb.js`。

## 为什么能抽出来（关键结论）

这份 PDF 每页正文用的是**子集化 Type0 字体 + Identity-H 编码**，并且每个字体都带 `/ToUnicode` CMap。所以：

- 不要按 UCS-2 直接解字节（会得到 `㌀`、`ₐ` 一类乱码）；
- 正确做法是：读页面的 `/Font` 资源 → 按 `Tf` 切换当前字体 → 用该字体的 ToUnicode 把 2 字节码映射成 Unicode。

脚本 `tools/kb/extract_flat.py` 就是这么做的，**不需要 OCR、不需要渲染成图**。页眉页脚（`CSN-FLT-02版本号：08修订号：28…页码`）与水印（`303883 邱启乐`）在清洗阶段去掉。

## 文件

> **注意**：`manual.txt` 与 `manual-raw.txt` 是手册正文的纯文本副本，属于内部规章原文，**只在本地生成、不进仓库**（`.gitignore` 已忽略 `docs/kb/manual*.txt`）。入库的是结构化产物：`clauses.json`、`index.md`、`rules*.json`、`rules-*.md`。

| 文件 | 内容 | 说明 |
|---|---|---|
| `manual.txt` | 全文 193 页，`<<<PAGE n>>>` 页标记 | 本地中间产物，不入库；流序拼接，中文可读，表格被拍平成一行文字 |
| `manual-raw.txt` | 未清洗的抽取结果 | 本地中间产物，不入库；调试抽取效果用 |
| `clauses.json` | 97 节 / 740 条款，含正文 | `sections[]`：id、title、page、text；节内 `clauses[]`：条款号 + 正文 |
| `index.md` | 章节目录（自动生成） | 每节一行：条款号、标题、页码、字数 |
| `rules.json` | **267 条规则**（训练章 166 + 资格章 101） | 字段：clause / topic / cond / threshold / subject / effect / chapter / doubt / in_kb |
| `rules-train.md` | 训练章规则表（3.x，pp45–106） | 人工（子代理逐页看图）提炼，含 11 条存疑清单 |
| `rules-qual.md` | 资格章规则表（4–7 章，pp107–169） | 同上，含 14 条存疑清单 |

`rules.json` 的 `in_kb` 表示该条款号能否在 `clauses.json` 中定位（当前 249/267）；`doubt=true` 是提炼时标记的存疑口径。

## 怎么查

```powershell
# 按条款号（会列出该条及其下级条款）
python tools\kb.py 3.4.4.3
python tools\kb.py 5.2.5.1

# 关键词全文检索
python tools\kb.py 90个连续日历日
python tools\kb.py 210

# 列出全部章节
python tools\kb.py --list

# 机器可读
python tools\kb.py 3.4.4.8 --json
```

PowerShell 里若中文乱码，先执行 `$env:PYTHONIOENCODING='utf-8'`（`tools/kb.py` 已尽量自设 UTF-8）。

## 已知限制

1. **表格被拍平**：4.1–4.3 航线检查评分表、3.x 各类记录表在抽取结果里是连续文字；需要"表格语义"时以 `rules-*.md` 为准，或再回原页看图。
2. **条款切分是启发式的**：按"条款号 + 中文"且数值单调递增切分，跨段落引用可能被吞进上一条；`in_kb=18` 条未定位的规则多属此因（如 `4.1.1.1／4.2.1.1` 合并写的单元格）。
3. **目录页码**取自 PDF 目录页，个别条目与原页差 1–2 页；`clauses.json` 里的 `page` 是按正文锚点反查的实际页。
4. 手册改版（新修订号）后必须重新生成，见下。

## 重新生成（手册换版时）

前置条件：本机要有一份手册 PDF（`*.pdf` 同样不入库），放在 `docs/` 下即可。

```powershell
# 在仓库根目录依次执行
python tools\kb\extract_flat.py   # PDF -> docs/kb/manual-raw.txt（本地，不入库）
python tools\kb\tocparse.py       # 目录页 -> _work/toc.json
python tools\kb\anchors2.py       # 各节标题在正文的真实位置 -> _work/anchors.json
python tools\kb\build_kb4.py      # manual.txt（本地）+ clauses.json / index.md / rules.json（入库）

# 改完源文件，务必同步发布副本，否则线上还是旧条款
python tools\kb\gen_catalog_js.py
node   tools\kb\gen_clauses_lite.js
node   tools\kb\sync_check.js     # 不一致会红
```

`_work/` 与 `docs/kb/manual*.txt` 都在 `.gitignore` 里，属于本地中间产物，换机器时重跑上面的命令即可再生成。

## 在网站里怎么用

- 规则引擎 `web/assets/rules.js` 的每条规则都带 `clause`（如 `3.4.4.3`）与条款标题；
- 页面上"为什么红"的抽屉用 `web/assets/clauses-lite.js` 展示条款原文 + 页码；
- 规则说明页（数据与规则 → 规则说明）用 `web/assets/rules-catalog.js` 渲染 267 条，经理可以直接看到"哪条规章、什么阈值、触发什么动作"。

> 该知识库属于公司内部规章资料：正文与 PDF 只在本地，不入库、不上传；站点发布的是 `web/assets` 里的条款子集与规则表，由部署密码门保护。
