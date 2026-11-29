# 飞行员资质台账 · Pilot Qualification Ledger

一个**离线可用**的单页看板：把飞行员资质表里的原始字段，按全生命周期阶段推算成「当前阶段 → 下一阶段的条件清单 → 缺口 → 到期预警」，给中队和训练管理看。

不做数据录入，也不改云端表格：**只把已有字段算成缺口和剩余天数**，算不出来的诚实标成「数据缺口」。

---

## 它管什么

### 全生命周期阶段链

```
学员 ─▶ A1 类副驾驶 ─▶ A2 类副驾驶 ─▶ B 类副驾驶 ─▶ C 类副驾驶 ─▶ D 类副驾驶 ─▶ E 类副驾驶
                                     └─▶ 巡航机长(Z) ─▶ A 类机长 ─▶ C 类机长 ─▶ D 类机长 ─▶ E 类机长 ─▶ F 类机长
                                                                                              └─▶ 教员
```

每条边都带三样东西：

| 维度 | 含义 | 例子 |
| --- | --- | --- |
| 进入条件 | 数值项（小时数、起落数、月数、检查项） | 本机型机长经历 ≥ 100 h |
| 内控线 | 内部把控的提前量，早于法定线 | 二检后 180 天内转 C 类 |
| 法定红线 | 规章/手册的硬期限，过了就必须处理 | 二检后 210 天内未转 C 类，退出该岗位 |

### 四个监控面

- **概览**：在册人数、红/橙/黄三级预警、阶段分布、待办提醒台
- **晋升监控**：副驾驶阶段晋升、拟升级机长、机长等级晋升、教员资格链
- **人员台账**：全员检索 + 单人档案（晋级条件清单、关键期限、运行资质、预警与建议动作）
- **数据体检**：把「缺字段导致算不出来」的项单列，补数据后判定自动出现

### 口径约定

- 只认表内字段：没有出生日期就不猜年龄，明确标成缺口
- 年龄、剩余天数按「表内最后修改时间」推算，不是当天
- 未补录 ≠ 不合格。缺字段一律显示「数据缺口 / 待回填」，不做否定判断
- 页面上的「晋级」按钮只写浏览器本地存储，属于演示，不回写任何表格

## 设计约束

这几条决定了代码为什么长这样，改之前先读：

1. **无后端、无框架、无构建**：双击 `web/index.html` 就能用，断网也能看。
2. **数据与代码彻底分离**：`data/` 整目录被 `.gitignore` 忽略，克隆仓库拿不到任何人员信息。
3. **规则只有一份**：`web/assets/engine.js` 同时被 Node 脚本和浏览器引用，线上线下不会算出两个答案。
4. **能在浏览器里算，就不上传**：导入的表格在本机解析、本机计算，结果只存 `localStorage`。

## 目录结构

```
.
├─ web/                       前端（可公开）
│  ├─ index.html              页面骨架
│  └─ assets/
│     ├─ app.css              全部样式
│     ├─ app.js               视图与交互
│     ├─ engine.js            规则引擎：阶段 / 缺口 / 预警（Node 与浏览器共用）
│     ├─ xlsx.js              浏览器内解 xlsx（拆 zip + DecompressionStream）
│     └─ boot.js              数据来源引导：data.js / 浏览器缓存 / 现场导入
├─ tools/                     数据管道与构建脚本
│  ├─ 更新台账.ps1            一键更新：拉取 → 合并 → 计算 → 出 data.js
│  ├─ pull-cloud.ps1          从云端多维表格拉全部分页
│  ├─ build-dump.js           合并分页 → dump.json
│  ├─ parse.js                本地 xlsx → 解包解析
│  ├─ gen.js                  调引擎 → data.js
│  ├─ make-master.js          生成汇总表 xlsx
│  ├─ make-collect.js         生成补录表 xlsx
│  └─ hooks/pre-commit        提交前拦截数据文件
├─ data/                      ❗全部忽略，不进 Git（只留 README.md 与配置示例）
│  ├─ local.json              本地配置：云端表链接（自己建，永不入库）
│  ├─ raw/                    原始 xlsx
│  ├─ work/                   中间产物（dump.json、云端分页、解包目录）
│  └─ build/data.js           前端读取的成品
├─ docs/                      说明文档
└─ .github/workflows/         CI：发现数据文件进入仓库即失败
```

## 数据怎么到页面

两条路，用同一套规则。

**路线一 · 本机生成**

```
云端多维表格 ──pull-cloud.ps1──▶ data/work/cloud/*.json ──build-dump.js──▶ data/work/dump.json
本地 xlsx ──parse.js──▶ data/work/unz/ + dump.json
                                        └──gen.js──▶ data/build/data.js ──▶ web/index.html
```

**路线二 · 浏览器现算**

```
《人员资质总表》.xlsx ──拖进页面──▶ assets/xlsx.js 解开 ──▶ engine.js 计算 ──▶ localStorage ──▶ 看板
```

第二条路全程在本机完成，页面没有后端、也没有任何接口调用。结果只存在当前浏览器，换机器或清缓存需重新导入。

### 单表模式：《人员资质总表.xlsx》

十几张分表是为了从云端同步才存在的中间形态，日常维护不需要。`tools/make-master.js` 把它们压成**一张表、一人一行、81 列**：

```
data/work/dump.json（或云端导出）──tablesToMaster()──▶ 人员资质总表（81 列）──make-master.js──▶ data/raw/人员资质总表.xlsx
                                                              ▲
                                         浏览器拖进来 ──masterToTables()──▶ 引擎认识的多表 ──▶ 实时计算
```

- 表里三张工作表：`说明`（怎么填）、`人员资质总表`（数据）、`字段字典`（每一列算什么）。
- 列名和顺序由 `web/assets/engine.js` 里的 `M_HEAD` 定义，**不要手动增删列**；要加字段先改引擎再重新生成。
- `masterToTables()` 与 `tablesToMaster()` 互为逆运算，`node tools/check-master.js` 会做往返比对，算出的结果必须与多表路径一致。
- 浏览器优先认 `人员资质总表`，找不到才退回旧的多表工作簿（`人员基础信息`）。

## 日常使用

**看台账**：双击 `web/index.html`（Chrome / Edge）。

**首次配置**（每个人一次）：把 `data/local.example.json` 复制成 `data/local.json`，填上云端表链接：

```json
{ "cloudUrl": "<你的在线表格链接>" }
```

`data/local.json` 被 `.gitignore` 忽略，不会进 Git。链接等同于数据访问凭据，不要写进 README、代码或群里。

**更新数据**（在仓库根目录）：

```powershell
# 从云端多维表格拉取（链接来自 data/local.json）
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1

# 临时换一张表
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1 -Url "https://..."

# 用本地导出的 xlsx
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1 -Local -Xlsx "D:\导出.xlsx"
```

跑完刷新页面，页脚会显示新的更新时间与更新人。

## 装成应用（PWA）

页面带 `manifest.webmanifest` 和一个只缓存骨架的 Service Worker（`web/sw.js`），装到桌面/手机后是一个独立窗口的应用：

| 平台 | 怎么装 |
| --- | --- |
| Chrome / Edge 桌面 | 地址栏右侧「安装」图标，或菜单 → 应用 → 安装此网站 |
| Android Chrome | 菜单 → 添加到主屏幕 |
| iPhone / iPad Safari | 分享 → 添加到主屏幕（用的是 `apple-touch-icon.png`） |

装好后**不会连着服务器**：数据仍然要自己拖进去，存在各自浏览器的 localStorage 里。Service Worker 只缓存 html/css/js/图标，`data/build/data.js` 明确排除在外。离线打开会显示上次导入的数据。

图标在 `web/assets/`：`icon.svg`（矢量源）、`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`（安卓自适应，内容在 80% 安全区）、`apple-touch-icon.png`（180）、`favicon-32.png`（32，两道人字纹，避免小尺寸糊掉）。改图标重画后，记得把 `manifest.webmanifest` 里的引用和 `sw.js` 的 `CACHE` 版本号一起改。

## 只发布网页，不发布数据

发布目标：`web/` 一个目录。静态托管（Cloudflare Pages / Vercel / 任意对象存储）都适用。

| 设置项 | 值 |
| --- | --- |
| Framework preset | None |
| Build command | 留空 |
| Build output directory | `web` |

命令行也可以：

```powershell
npx wrangler pages deploy web --project-name pilot-qual-ledger
```

线上行为：

1. 打开先看到**引导页**（线上没有 `data.js`）。
2. 拖入多表工作簿 → 本机解析计算 → 直接进看板。
3. 也可以选本机生成的 `data.js`。
4. 之后刷新仍可用（缓存在浏览器）；配置页「换一份数据」可清掉重来。

> 线上控制台会出现一条 `../data/build/data.js` 的 404，属预期：该文件本就不该发布，页面对它做了容错。

## 数据安全：三道闸

1. **`.gitignore`**：`data/**` 整目录忽略，外加 `*.xlsx / *.xls / *.csv / *.dbt / *.pdf / *.docx` 兜底——改名也进不来。
2. **pre-commit 钩子**：扫描暂存区，发现 `data/` 或表格文件即中止提交。
3. **CI 守卫**：`.github/workflows/guard-data.yml` 在 GitHub 侧再拦一次，推上去带了数据文件就标红。

启用钩子（每个克隆一次）：

```powershell
git config core.hooksPath tools/hooks
```

自查（每次 push 前 10 秒）：

```powershell
git ls-files | Select-String -Pattern '^data/|\.(xlsx|xls|csv|dbt|pdf|doc|docx)$' |
  Select-String -NotMatch '^data[\\/](README\.md|local\.example\.json)$'
# 输出为空 = 干净
```

> 钩子只管本机提交；网页端直接上传会绕过它，所以还有 CI 那一道。

## 约定

- 页面数据来源按优先级：`data/build/data.js` → 浏览器缓存 → 引导页现场导入。**不要手改** `data.js`，每次更新都会被覆盖。
- 判定规则只在 `web/assets/engine.js` 一处，改完跑更新脚本或重新导入表格，页面自动跟着变。
- 页面上的「晋级 / 确认晋级」只写 `localStorage`，不写回表格。
- 涉及具体判定依据的字段改动，先跟训练管理口径对一遍再改代码。
