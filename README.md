# 深圳飞行五分部 · 飞行员资质台账

一个**纯静态、无构建**的网页工具：把金山多维表格导出的整份 Excel 拖进浏览器，就地算出每个人的**技术阶段、训练缺口、资质到期与预警**，并给出规章依据。默认数据不上传、不联网、只存在本机浏览器里；也支持**可选的云端数据源**——WPS AirScript 把整份快照推到自己的 Cloudflare KV，网页自动读取（见 `docs/云数据源-AirScript.md`）。

> 现在处于 P6：导入（P2）、规则层（P3）、外壳与驾驶舱/预警中心（P4）、四屏（P5）已完成；**打印/另存 PDF、筛选写进 URL、手机卡片流**已上线。名册、矩阵、预警中心的筛选可以直接收藏或转发链接。投屏（`?tv=1`）按用户要求取消，代码已移除。

---

## 快速开始

1. 双击 `web/index.html`（Chrome/Edge）。
2. 线上打开 https://szxpd.776645.xyz ，两种进入方式：**输入密码**（读云端最新快照）或**选择 Excel**（本机解析，免密码）。
3. 云端数据取回后自动打开看板，并缓存在本机浏览器；本机 Excel 导入只在那台电脑生效，不写云端。

命令行/离线方式：

```powershell
# 从云端多维表格拉取最新数据，生成 data/build/data.js，再刷新网页
powershell -ExecutionPolicy Bypass -File .\tools\更新台账.ps1

# 用一份本地导出的 xlsx（离线）
.\tools\更新台账.ps1 -Local -Xlsx "D:\导出的台账.xlsx"
```

---

## 数据从哪来

| 来源 | 用途 | 说明 |
|---|---|---|
| 金山多维表格《深圳飞行五分部》 | **唯一真源** | 48 张工作表、约 123 人、1130 数据行 |
| 导出的 `.xlsx` | 网页导入 | 必须导出全部工作表，表头在第一行 |
| 云端快照 `/api/ledger`（可选） | 密码进入后网页自动读取 | WPS AirScript 每次推整份快照到 Cloudflare KV；未配置或还没推送时，登录页会提示没有取到台账 |
| 《飞行技术管理手册》CSN-FLT-02 R08-28 | 规则与条款依据 | PDF 已转成知识库 `docs/kb/`，不用再翻原页 |

**只读约定**：云端那张多维表格只读，任何脚本/页面都不得写入、增删或改结构。`tools/pull-cloud.ps1` 只拉分页数据。

---

## 目录

```
web/              发布物（可直接静态托管）
  index.html      外壳：脚本顺序（xlsx→schema→ingest→engine→rules→boot→ui→views→app2）
  assets/
    app2.js       应用外壳：导航、路由、数据与规则页（数据源面板/规则说明）、打印页眉、无数据时的加载与本地导入遮罩
    raw.js        原始记录表抽取（队伍与事务用的 8 张表，随 DATA 一起存）
    views/
      cockpit.js  驾驶舱：四级 KPI、阶段态势、班组对比、今日必办、数据缺口
      alerts.js   预警中心：四级看板、筛选（进 URL）、抽屉、CSV 导出
      roster.js   人员名册：筛选、全量表格、个人档案抽屉、CSV 导出
      health.js   健康与体检：BMI/血压/锻炼/抽烟标签、BMI 分布、历史抽屉
      channel.js  晋升通道：副驾驶/机长/教员三页，阶段漏斗 + 看板 + 卡点
      promotion.js 拟升级监控 / 左座监控：两道过渡关口的独立页
      matrix.js   资质矩阵：九类运行资质 × 人、英语到期着色、覆盖度
      team.js     队伍与事务：八类记录分页表、页内搜索、日期归一
    ui.js         共享小件：元素工厂、级别语义、抽屉、标签
    v2.css        设计系统 v2：机身深蓝 + 状态语义色（状态色只表示状态）
    print.css     打印/另存 PDF 版式：A4 横向、页眉与签字栏、表头重复
    engine.js     ★ 事实计算：阶段、剩余天数、缺口（Node 与浏览器共用）
    rules.js      ★ 规则判定：40 条可执行规则 + 条款/证据/动作（P3）
    rules-catalog.js  规则说明页目录（267 条，生成物）
    clauses-lite.js   规则引用的条款原文（生成物，抽屉里展示）
    ingest.js     48 表导入、清洗、校验
    schema.js     48 表字段字典（生成物）
    xlsx.js       工作簿解析（零依赖）
    boot.js       数据来源选择、云端快照拉取与引导页
  sw.js / manifest.webmanifest / _headers   PWA 与部署头
tools/            本机脚本（不进网页，全部可提交）
  更新台账.ps1    一键：云端或本地 → dump → data.js
  pull-cloud.ps1  云端分页拉取（只读）
  build-dump.js / parse.js / gen.js
  kb.py           条款查询：python tools\kb.py 3.4.4.8
  kb/             手册 → 知识库抽取管线 + 规则库生成 + 条款/同步回查
  test_ingest.mjs / test_rules.mjs   导入与规则回归（末行 PASS 才算过；没有私有工作簿时 test_ingest 打印 SKIP）
  test_boot_cloud.mjs   云端刷新 / 60 秒自动同步 / 本地模式不轮询（vm 造环境，不启浏览器）
  test_ledger_api.mjs  云端台账接口自测（内存 KV，不联网）
  gate_test.mjs  密码门与数据接口路由自测
  ego-p5.mjs / ego-p6.mjs   浏览器验收：四屏回归 / 打印、URL 筛选、手机卡片、空态（需 Full Access）
  make_datajs.cjs 从整份 xlsx 重新生成 data/build/data.js
  gen_schema.py + live-schema.json   重新生成 web/assets/schema.js
  ego-smoke.mjs   ego-browser 页面冒烟（需 danger-full-access）
  wps-airscript/  WPS 侧脚本：探针.js（只读自检）、推送快照.js（整份快照 → /api/ingest）
  icons/          PWA 图标生成
  hooks/          pre-commit：拦截数据文件入库
worker/           部署密码门 + 云端台账接口（Cloudflare Worker，读 SITE_PASSWORD / INGEST_TOKEN）
  gate.js         密码门与路由
  ledger-api.js   /api/ingest（AirScript 推送）、/api/ledger（网页读取，走密码门）
functions/        Pages 版适配器：_middleware.js 把请求转发给 worker/gate.js
docs/             方案、数据解剖、手册知识库、原件 PDF（PDF 不入库）
data/             全部 gitignore：raw 导出、work 中间产物、build/data.js
（无临时目录：开发脚本在 tools/，测试数据在 data/）
```

---

## 常用命令

```powershell
# 1. 回归（改 ingest/engine/rules 后必跑，末行要 PASS）
node tools\test_ingest.mjs
node tools\test_rules.mjs
node tools\gate_test.mjs          # 密码门与 /api 路由用例
node tools\test_ledger_api.mjs    # 云端台账接口：内存 KV 往返
node tools\kb\clause_check.js     # 代码里的条款号是否真在手册正文
node tools\kb\sync_check.js       # 知识库与网页发布物是否一致（部署前必跑）

# 2. 手册条款查询（规则写进代码前先查原文）
python tools\kb.py 3.4.4.8
python tools\kb.py 90个连续日历日
python tools\kb.py --list

# 3. 手册换版后重建知识库（4 步，见 docs/kb/README.md）
python tools\kb\extract_flat.py
python tools\kb\tocparse.py
python tools\kb\anchors2.py
python tools\kb\build_kb4.py
    # 规则表有改动时，再补两步
    python tools\kb\gen_rules_json.py
    python tools\kb\gen_catalog_js.py
```

> Windows 提示：不要用管道接 `node`/`git` 的输出（本机沙箱会报 named pipe 拒绝）；中文乱码时先 `$env:PYTHONIOENCODING='utf-8'`。

---

## 设计约束（不要破）

1. **无后端、无框架、无构建**：双击可用、断网可看。改代码不需要 `npm`。
2. **默认数据不出本机**：解析与计算都在浏览器；仓库里 `data/**` 整目录忽略，`*.xlsx/*.csv/*.pdf` 全局忽略，另有 pre-commit 与 CI 双闸。启用云端数据源时，快照只进使用者自己的 Cloudflare KV（需显式配置 `LEDGER` + `INGEST_TOKEN`），不经过任何第三方服务。
3. **规则只有一份**：事实与阈值写在 `web/assets/engine.js`（算）与 `web/assets/rules.js`（判），页面里出现 `120`/`210`/`45` 这类数字就是 bug。
4. **每条预警可解释**：必须带条款号、算式、建议动作（见 `docs/架构-v2-确认.md` §7）。
5. **手册是权威**：判定口径以 R08-28 为准；存疑条款按更严一侧实现并标"待确认"。

---

## 隐私

`人员综合信息`、`健康信息收集_月度` 含身份证、家庭、健康等信息。页面默认遮蔽敏感字段，导出前弹确认；不要把这些数据发给外部工具或粘贴到网上。

启用云端数据源后，整份快照（含上述敏感表）会存进你账号下的 Cloudflare KV（键 `ledger:current`），并由 `/api/ledger` 在密码门之后提供给浏览器。Cloudflare 账号请开 2FA；`INGEST_TOKEN` 只发给 WPS AirScript，泄露后立即轮换。不想上云就删掉 `LEDGER` 绑定，接口自动 404，网页回到手动导入。

---

## 部署

`web/` 目录即发布物（`wrangler.jsonc` 的 `assets.directory` 就是 `./web`，实测整个目录 32 个文件 0.58MB）。也可直接丢到任意静态服务器或共享盘。

### 部署密码门（可选，只在云端生效）

`worker/gate.js` 是 Cloudflare Worker：**环境变量 `SITE_PASSWORD` 设了就要输密码，不设就直通**。本地双击 `index.html`（`file://`）没有服务端，永远不需要密码。

```powershell
npx wrangler secret put SITE_PASSWORD    # 交互输入，密码不进仓库也不进命令行历史
npx wrangler deploy
```

项目是 **Pages**（Git 自动部署）而不是 Worker 时：同一份逻辑由 `functions/_middleware.js` 转发，密码在 Dashboard → Pages 项目 → Settings → Environment variables（Production，选 Encrypt）里加，加完必须 **Retry deployment** 才生效。两种类型的分步截图级说明见 `docs/部署-密码门.md`。

行为：未登录时所有路径（包括 `/assets/clauses-lite.js`）返回 401 登录页（深蓝夜空 + 航迹云动画，纯 CSS/SVG，无外部图片），连条款原文都取不到；登录页提供两种进入方式——**密码进入**（只认云端快照，7 天 `HttpOnly; Secure; SameSite=Lax` cookie，时间戳 + HMAC，不含明文密码，自动续期）与**选择 Excel 进入**（免密码，本地模式，读不到云端接口）；改密码后旧 cookie 全部失效；访问 `/?logout=1` 可主动退出；被 401 过之后 Service Worker 会清缓存，避免断网时翻出旧外壳。本地 Excel 模式能看静态页面与规则，但拿不到人员数据。

`sync_check.js` 会检查 `run_worker_first: true`、`ASSETS` 绑定、以及代码里有没有写死密码；`node tools\gate_test.mjs` 覆盖密码门、两种进入方式与 `/api` 路由。细节见 `docs/部署-密码门.md`。

> 说明：这是门锁不是堡垒（密码共享即谁都能进）。要按内部资料级别保护，用 Cloudflare Access 或内网托管；`worker/gate.js` 与 Access 可以并存，也可以只要 Access。

### 云端数据源（可选）

想让网页打开就是最新台账，不再手动导 Excel：

```powershell
npx wrangler kv namespace create LEDGER   # 把返回的 id 填进 wrangler.jsonc
npx wrangler secret put INGEST_TOKEN      # 交互输入一串随机令牌（32 位以上）
npx wrangler deploy
```

再到 WPS 多维表格的 AirScript 里粘贴 `tools/wps-airscript/推送快照.js` 并填写 `TOKEN`，`DOC_NAME` 改成台账名（会显示在网页「数据源」卡片上）；先把 `DRY_RUN` 保持 `true` 干跑，行数对得上再改 `false` 发送；最后在 WPS「自动化」里加定时触发或手动运行。

没配置 `LEDGER` / `INGEST_TOKEN` 时，`/api/ingest` 返回 503、`/api/ledger` 返回 404；密码进入后页面显示“没有取到台账 + 回到登录页”，改用登录页的 Excel 入口仍可正常使用。完整步骤、Pages 版本配置、回滚与安全说明见 **`docs/云数据源-AirScript.md`**。

**知识库与部署的关系（容易踩的坑）**

| 在哪 | 是什么 | 会不会上线 |
|---|---|---|
| `docs/kb/*.json`、`*.md` | 知识库的**结构化源文件**（740 条款、267 条规则、条款索引） | 不会。只发布 `web/`，`docs/` 不参与 |`
| `web/assets/rules.js` | 40 条可执行规则的**代码**（手写） | 会 |
| `web/assets/rules-catalog.js` | 267 条规则表的**发布副本**（`tools/kb/gen_catalog_js.py` 生成） | 会 |
| `web/assets/clauses-lite.js` | 规则会用到的条款原文子集（当前 138 条，`tools/kb/gen_clauses_lite.js` 生成） | 会 |
| `docs/.../手册 R08-28 正文.pdf` | 手册原件 | **从不入库**（`.gitignore` 里的 `*.pdf`） |
| `docs/kb/manual*.txt` | 手册正文的纯文本副本 | **不入库**（`.gitignore` 已忽略），本地生成 |

所以：浏览器**不读** `docs/kb`，条款原文与规则表都在上面三个 js 里；`docs/kb` 的结构化产物（`clauses.json`、`rules*.json/md`）应提交，手册正文副本与 PDF 不提交；改了源文件后必须重新生成发布副本，否则线上还是旧条款——这正是 `node tools\kb\sync_check.js` 要拦的事（比对条数、条款覆盖、`docs/` 引用、体积预算）。

手册换版时，PDF 只存在于本地：把新 PDF 放到 `docs/`，按"四条命令"第 3 步重跑，再重生成两个 js，最后跑一遍 `sync_check.js` 与三套回归。

发布前确认：仓库里没有 `data/`，`sw.js` 的缓存版本号已随资源更新，`sync_check.js` 末行 PASS，`node tools\test_ledger_api.mjs` 末行“全部通过”；要开密码门就先 `wrangler secret put SITE_PASSWORD` 再部署。

> 公开站提示：`web/` 里的 267 条规则与 138 条条款原文会随站点公开（人员数据始终不进站点）。要么开上面那个密码门，要么用 Cloudflare Access，要么内网托管。

---

## 文档

| 文件 | 内容 |
|---|---|
| `docs/架构-v2-确认.md` | **当前架构基准**：分层、数据契约、规则层、6 屏 IA、设计系统、路线图、待拍板项 |
| `docs/数据解剖与字段映射-v1.md` | 48 表角色判定、实体字段映射、规范化规则、导入契约 |
| `docs/P2-导入引擎-实现说明.md` | 导入器分层、17 类校验码、实测数据、已知限制 |
| `docs/P3-规则层-实现说明.md` | 规则对象、40 条规则分布、实测计数、沉默原因、回归命令 |
| `docs/P4-骨架与驾驶舱-实现说明.md` | 六屏外壳、驾驶舱/预警中心、数据流、视觉规范、实测与已知问题 |
| `docs/P5-四屏-实现说明.md` | 人员名册/晋升通道/资质矩阵/队伍与事务：数据流、每屏实现、实测、限制 |
| `docs/数据源管理与退出登录.md` | 配置页切换/清除数据源、退出登录（保留或清空）、无数据遮罩 |
| `docs/部署-密码门.md` | 环境变量 `SITE_PASSWORD` 密码门：原理、配置、行为、自测、局限 |
| `docs/云数据源-AirScript.md` | WPS AirScript → Cloudflare KV → 网页：KV/令牌配置、WPS 操作、行为、回滚、安全 |
| `docs/kb/README.md` | 手册知识库：抽取原理、文件说明、查询方式、重生成步骤 |
| `docs/kb/rules-train.md` / `rules-qual.md` | 267 条规则表（训练章 166 / 资格章 101）与存疑清单 |
| `docs/kb/rules-v2.json` | 规则库机器可读版（规则代码与说明页的数据源） |






