# 飞行员资质台账

一个**离线可用**的单页看板：把《人员资质总表》里的原始字段，算成阶段、缺口和到期预警，用一张网页给中队看。

- 前端：`web/index.html`（无框架、无构建，双击即可打开）
- 数据：`data/build/data.js`（由脚本生成，**不入库**）
- 代码：`tools/` 下的 Node / PowerShell 脚本
- 数据与网页彻底分离：`data/` 整个目录被 `.gitignore` 忽略，克隆仓库不会带上任何人员信息

---

## 目录结构

```
SZXPilotData/
├─ web/                       前端（可提交、可公开）
│  ├─ index.html              页面骨架
│  └─ assets/
│     ├─ app.css              全部样式
│     ├─ app.js               全部视图逻辑
│     ├─ engine.js            规则引擎（阶段/缺口/预警），Node 与浏览器共用
│     ├─ xlsx.js              浏览器内解 xlsx（拆 zip + DecompressionStream）
│     └─ boot.js              数据来源引导：data.js / 浏览器缓存 / 现场导入
├─ tools/                     生成数据的代码（可提交）
│  ├─ 更新台账.ps1            一键更新：拉云端 → 合并 → 算 → 出 data.js
│  ├─ pull-cloud.ps1          从金山文档多维表格拉全部分页
│  ├─ build-dump.js           合并分页 → dump.json
│  ├─ parse.js                本地 xlsx → 解包解析
│  ├─ gen.js                  算阶段/缺口/预警 → data.js
│  ├─ make-master.js          生成《人员资质总表.xlsx》
│  ├─ make-collect.js         生成《数据补录表.xlsx》
│  └─ hooks/pre-commit        提交前拦截 data/ 与表格文件
├─ data/                      ❗全部忽略，不进 Git
│  ├─ raw/                    原始 xlsx
│  ├─ work/                   中间产物（dump.json、云端分页、解包目录）
│  ├─ build/data.js           前端读取的成品
│  └─ README.md               目录说明（唯一保留在 Git 里的文件）
├─ docs/                      文档（可提交）
│  ├─ 台账使用说明.md         各视图的口径与字段说明
│  ├─ 《飞行技术管理手册》…pdf  判定依据（内部资料，只放本地、已忽略）
│  └─ 原型/index.html         早期原型（仅留档）
└─ README.md
```

## 数据怎么流到页面

两条路，用的都是同一套规则（`web/assets/engine.js`）。

**路线一：本机生成（默认）**

```
金山文档多维表格 ──pull-cloud.ps1──▶ data/work/cloud/*.json ──build-dump.js──▶ data/work/dump.json
本地 xlsx ──parse.js──▶ data/work/unz/ + dump.json
                                          └──gen.js──▶ data/build/data.js ──▶ web/index.html
```

**路线二：在浏览器里现算（线上用这条）**

```
云端导出的多表工作簿 ──拖进页面──▶ assets/xlsx.js 解开 ──▶ engine.js 计算 ──▶ localStorage ──▶ 看板
```

第二条路全程在本机浏览器里完成，**不上传任何文件**：页面没有后端，也没有任何接口调用。
算完的结果只存在这台电脑的这个浏览器里（localStorage），换机器或清缓存就要重新导入一次。

## 日常使用

**看台账**：双击 `web/index.html`（Chrome / Edge）。

**更新数据**（在仓库根目录）：

```powershell
# 从云端多维表格拉取（默认）
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1

# 用本地导出的 xlsx
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1 -Local -Xlsx "D:\导出.xlsx"
```

跑完后刷新页面即可，页脚会显示新的更新时间与更新人。

## 发布到 GitHub 之前

数据安全靠三层，任何一层单独都够用：

1. **`.gitignore`**：`data/**` 整目录忽略，外加 `*.xlsx / *.xls / *.csv / *.dbt / ~$*` 兜底——文件改名也进不来。
2. **提交前钩子**：`tools/hooks/pre-commit` 会扫描暂存区，发现 `data/` 或表格文件就中止提交。
3. **人工自查**（每次 push 前 10 秒）：

```powershell
git ls-files | Select-String -Pattern '^data/|\.(xlsx|xls|csv|dbt|pdf|doc|docx)$' |
  Select-String -NotMatch '^data[\\/]README\.md$'
# 输出为空 = 干净（data/README.md 是唯一允许留在库里的 data 文件）
```

启用钩子（一次性，每个克隆都要做一遍）：

```powershell
git config core.hooksPath tools/hooks
```

> 钩子只管“本机提交”。如果哪天换了电脑或用了图形客户端，请把上面的 `git ls-files` 自查当作最后一道闸。

## 发布到 Cloudflare Pages（只发网页，不发数据）

**只发布 `web/` 这一个目录**，其余一概不传。`data/` 里是 123 人的姓名、等级、到期日，属于内部资料。

Cloudflare 控制台里这样填：

| 项目 | 填什么 |
| --- | --- |
| Framework preset | None |
| Build command | 留空 |
| Build output directory | `web` |

用命令行也行：

```powershell
npx wrangler pages deploy web --project-name szxpilotdata
```

发布后的行为：

1. 打开网址先看到**引导页**（因为线上没有 `data.js`）。
2. 把云端导出的多表工作簿拖进去 → 浏览器本地解析、本地计算 → 直接进看板。
3. 也可以选本机跑出来的 `data.js`，同样只在本地读。
4. 之后刷新仍可用（结果缓存在这台机器的浏览器里）；配置页的「换一份数据」可以清掉重来。

> 线上打开时浏览器控制台会有一条 `../data/build/data.js` 的 404，这是**预期**的：那个文件本来就不该发布，页面对它做了容错。
>
> 只发 `web/` 的话，访客拿到的是空壳页面，任何人的数据都不会经过服务器。

## 一些约定

- 页面数据来源按优先级：`data/build/data.js` → 浏览器缓存 → 引导页现场导入。**不要手改** `data.js`，它每次更新都会被覆盖。
- 判定规则写在 `web/assets/engine.js`（Node 和浏览器共用这一份），改动后跑一遍更新脚本或重新导入表格，页面会自动跟着变。
- 页面上的“晋级 / 确认晋级”只是本页演示，写在浏览器 localStorage 里，不写回表格。
- `docs/台账使用说明.md` 里是各视图的口径说明，改字段前先对一遍。
- 手册 PDF 等内部文档不进仓库（`*.pdf / *.doc / *.docx` 已忽略），本机放 `docs/` 自行留存。
